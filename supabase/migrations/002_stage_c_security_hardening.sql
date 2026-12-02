-- Stage C forward migration for installations that already applied 001_initial.sql.
-- This migration intentionally does not connect to or apply changes to any database.
-- It upgrades the original schema in place, closes direct-client privilege paths,
-- and moves credit mutations into one locked, idempotent database transaction.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Bring older table layouts up to the current application contract.
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists updated_at timestamptz not null default now();
alter table public.user_api_keys
  add column if not exists updated_at timestamptz not null default now();
alter table public.ai_model_configs
  add column if not exists capability text not null default 'text',
  add column if not exists thinking boolean not null default false,
  add column if not exists credit_cost integer not null default 1,
  add column if not exists fallback_model_id text,
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();
alter table public.credit_accounts
  add column if not exists version integer not null default 0,
  add column if not exists updated_at timestamptz not null default now();
alter table public.app_releases
  add column if not exists updated_at timestamptz not null default now();
alter table public.announcements
  add column if not exists updated_at timestamptz not null default now();

-- Refuse to silently preserve invalid legacy credit data. The migration should
-- stop and be reviewed if historical rows violate these invariants.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.credit_accounts'::regclass
      and conname = 'credit_accounts_balance_nonnegative_check'
  ) then
    alter table public.credit_accounts
      add constraint credit_accounts_balance_nonnegative_check
      check (balance >= 0) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.credit_accounts'::regclass
      and conname = 'credit_accounts_version_nonnegative_check'
  ) then
    alter table public.credit_accounts
      add constraint credit_accounts_version_nonnegative_check
      check (version >= 0) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.credit_transactions'::regclass
      and conname = 'credit_transactions_amount_nonzero'
  ) then
    alter table public.credit_transactions
      add constraint credit_transactions_amount_nonzero
      check (amount <> 0) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.credit_transactions'::regclass
      and conname = 'credit_transactions_type_valid'
  ) then
    alter table public.credit_transactions
      add constraint credit_transactions_type_valid
      check (type in ('ai_request', 'voiceover', 'reward_ad', 'admin_grant', 'refund')) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.app_releases'::regclass
      and conname = 'app_releases_platform_valid'
  ) then
    alter table public.app_releases
      add constraint app_releases_platform_valid
      check (platform in ('windows', 'android')) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.app_releases'::regclass
      and conname = 'app_releases_status_valid'
  ) then
    alter table public.app_releases
      add constraint app_releases_status_valid
      check (status in ('draft', 'staged', 'published', 'paused', 'superseded')) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.announcements'::regclass
      and conname = 'announcements_platform_valid'
  ) then
    alter table public.announcements
      add constraint announcements_platform_valid
      check (target_platform is null or target_platform in ('windows', 'android', 'all')) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.admin_roles'::regclass
      and conname = 'admin_roles_role_valid'
  ) then
    alter table public.admin_roles
      add constraint admin_roles_role_valid
      check (role in ('admin', 'super_admin')) not valid;
  end if;
end;
$$;

alter table public.credit_accounts validate constraint credit_accounts_balance_nonnegative_check;
alter table public.credit_accounts validate constraint credit_accounts_version_nonnegative_check;
alter table public.credit_transactions validate constraint credit_transactions_amount_nonzero;
alter table public.credit_transactions validate constraint credit_transactions_type_valid;
alter table public.app_releases validate constraint app_releases_platform_valid;
alter table public.app_releases validate constraint app_releases_status_valid;
alter table public.announcements validate constraint announcements_platform_valid;
alter table public.admin_roles validate constraint admin_roles_role_valid;

-- Replace the original global idempotency uniqueness with per-user uniqueness.
-- The old schema's global constraint prevents independent users from reusing a
-- request key and does not express the intended ownership boundary.
alter table public.credit_transactions
  drop constraint if exists credit_transactions_idempotency_key_key;
create unique index if not exists credit_transactions_user_idempotency_idx
  on public.credit_transactions(user_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists credit_transactions_user_id_idx
  on public.credit_transactions(user_id);
create index if not exists credit_transactions_created_at_idx
  on public.credit_transactions(created_at);

-- Seed only missing model IDs; preserve any existing operator-configured row.
create unique index if not exists ai_model_configs_model_id_idx
  on public.ai_model_configs(model_id);
insert into public.ai_model_configs (name, model_id, capability, thinking, credit_cost, enabled)
select seed.name, seed.model_id, seed.capability, seed.thinking, seed.credit_cost, true
from (values
  ('Brain High', 'gemini-3.8-flash', 'text', true, 3),
  ('Brain Balanced', 'gemini-3.6-flash', 'text', true, 2),
  ('Brain Low', 'gemini-3.5-flash-lite', 'text', false, 1),
  ('Voiceover High', 'gemini-3.8-flash-tts', 'tts', false, 3),
  ('Voiceover Balanced', 'gemini-3.8-flash-lite-tts', 'tts', false, 2)
) as seed(name, model_id, capability, thinking, credit_cost)
where not exists (
  select 1 from public.ai_model_configs existing where existing.model_id = seed.model_id
);

-- Correct the original Brain Balanced default for rows not changed by an administrator.
-- The admin-models Edge Function increments version on edits, so operator overrides stay intact.
update public.ai_model_configs
set thinking = true, updated_at = now()
where model_id = 'gemini-3.6-flash'
  and name = 'Brain Balanced'
  and version = 1
  and thinking is distinct from true;

-- ---------------------------------------------------------------------------
-- Reliable signup provisioning and backfill.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', '')),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;

  insert into public.credit_accounts (user_id, balance)
  values (new.id, 0)
  on conflict (user_id) do nothing;

  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_tornado on auth.users;
create trigger on_auth_user_created_tornado
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

insert into public.profiles (id, email, full_name, avatar_url)
select
  users.id, users.email,
  coalesce(nullif(users.raw_user_meta_data ->> 'full_name', ''), nullif(users.raw_user_meta_data ->> 'name', '')),
  nullif(users.raw_user_meta_data ->> 'avatar_url', '')
from auth.users as users
on conflict (id) do nothing;

insert into public.credit_accounts (user_id, balance)
select profiles.id, 0 from public.profiles
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Safe non-recursive admin helper. Drop known dependent policies first because
-- the legacy overload accepted an arbitrary UUID and must no longer exist.
-- ---------------------------------------------------------------------------
drop policy if exists "Only admins can manage models" on public.ai_model_configs;
drop policy if exists "Admins can view admin roles" on public.admin_roles;
drop policy if exists "Admins can view audit logs" on public.admin_audit_logs;
drop function if exists public.is_admin_user(uuid);

create or replace function public.is_admin_user()
returns boolean
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $$
  select exists (select 1 from public.admin_roles where user_id = auth.uid())
$$;
revoke all on function public.is_admin_user() from public, anon;
grant execute on function public.is_admin_user() to authenticated;

-- ---------------------------------------------------------------------------
-- Atomic and idempotent balance + ledger update.
-- The credit-account row lock serializes concurrent mutations for the user.
-- ---------------------------------------------------------------------------
create or replace function public.apply_credit_transaction(
  p_user_id uuid,
  p_amount integer,
  p_type text,
  p_idempotency_key text,
  p_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_account_id uuid;
  v_balance integer;
  v_existing record;
  v_new_balance integer;
  v_rows integer;
  v_transaction_id uuid;
begin
  if p_user_id is null or p_amount is null or p_amount = 0 then
    raise exception 'Invalid credit transaction arguments' using errcode = '22023';
  end if;
  if p_type is null or p_type not in ('ai_request', 'voiceover', 'reward_ad', 'admin_grant', 'refund') then
    raise exception 'Invalid credit transaction type' using errcode = '22023';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or length(p_idempotency_key) > 200 then
    raise exception 'Invalid idempotency key' using errcode = '22023';
  end if;
  if p_type in ('reward_ad', 'admin_grant', 'refund') and p_amount < 0 then
    raise exception 'Credit grants must be positive' using errcode = '22023';
  end if;
  if p_type in ('ai_request', 'voiceover') and p_amount > 0 then
    raise exception 'AI usage charges must be negative' using errcode = '22023';
  end if;

  select id, amount, balance_after, type into v_existing
  from public.credit_transactions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.amount <> p_amount or v_existing.type <> p_type then
      raise exception 'Idempotency key was reused with different transaction details' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'success', true, 'idempotent', true,
      'transactionId', v_existing.id, 'amount', v_existing.amount,
      'balanceAfter', v_existing.balance_after
    );
  end if;

  select id, balance into v_account_id, v_balance
  from public.credit_accounts
  where user_id = p_user_id
  for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'credit_account_missing');
  end if;

  -- Re-check after waiting for the account lock so same-user retries serialize.
  select id, amount, balance_after, type into v_existing
  from public.credit_transactions
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.amount <> p_amount or v_existing.type <> p_type then
      raise exception 'Idempotency key was reused with different transaction details' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'success', true, 'idempotent', true,
      'transactionId', v_existing.id, 'amount', v_existing.amount,
      'balanceAfter', v_existing.balance_after
    );
  end if;

  v_new_balance := v_balance + p_amount;
  if v_new_balance < 0 then
    return jsonb_build_object('success', false, 'error', 'insufficient_credits', 'balanceAfter', v_balance);
  end if;

  update public.credit_accounts
  set balance = v_new_balance, version = version + 1, updated_at = now()
  where id = v_account_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Credit account update affected an unexpected number of rows';
  end if;

  insert into public.credit_transactions (user_id, type, amount, balance_after, idempotency_key, description)
  values (p_user_id, p_type, p_amount, v_new_balance, p_idempotency_key, p_description)
  returning id into v_transaction_id;

  return jsonb_build_object(
    'success', true, 'idempotent', false,
    'transactionId', v_transaction_id, 'amount', p_amount,
    'balanceAfter', v_new_balance
  );
end;
$$;
revoke all on function public.apply_credit_transaction(uuid, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.apply_credit_transaction(uuid, integer, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Repair all security-sensitive policies and table grants.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_api_keys enable row level security;
alter table public.ai_model_configs enable row level security;
alter table public.user_devices enable row level security;
alter table public.credit_accounts enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.ai_usage_events enable row level security;
alter table public.app_releases enable row level security;
alter table public.announcements enable row level security;
alter table public.announcement_receipts enable row level security;
alter table public.admin_roles enable row level security;
alter table public.admin_audit_logs enable row level security;

-- Users may read their own profile and update only display fields. Email is
-- Auth-owned; suspended/identity fields remain server-only.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "Users can update own non-privileged fields" on public.profiles;
create policy "Users can update own non-privileged fields" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
revoke update on table public.profiles from anon, authenticated;
grant update (full_name, avatar_url) on table public.profiles to authenticated;

-- Encrypted provider keys are accessible only by the authenticated Edge Function.
drop policy if exists "Users can manage own api keys" on public.user_api_keys;
revoke all on table public.user_api_keys from anon, authenticated;

-- Model catalog: authenticated read only; all mutations go through admin functions.
drop policy if exists "Authenticated users can view models" on public.ai_model_configs;
create policy "Authenticated users can view models" on public.ai_model_configs
  for select using (auth.role() = 'authenticated');
revoke insert, update, delete on table public.ai_model_configs from anon, authenticated;
grant select on table public.ai_model_configs to authenticated;

-- Credit balances and ledger are read-only to the owner; mutation is RPC-only.
drop policy if exists "Users can view own credit account" on public.credit_accounts;
create policy "Users can view own credit account" on public.credit_accounts
  for select using (auth.uid() = user_id);
revoke insert, update, delete on table public.credit_accounts from anon, authenticated;
grant select on table public.credit_accounts to authenticated;
drop policy if exists "Users can view own credit transactions" on public.credit_transactions;
create policy "Users can view own credit transactions" on public.credit_transactions
  for select using (auth.uid() = user_id);
revoke insert, update, delete on table public.credit_transactions from anon, authenticated;
grant select on table public.credit_transactions to authenticated;

-- Device registration and announcement receipts remain owner-scoped. These
-- policies are recreated so a partially migrated legacy database cannot keep
-- broad access if RLS was previously disabled.
drop policy if exists "Users can manage own devices" on public.user_devices;
create policy "Users can manage own devices" on public.user_devices
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can view own announcement receipts" on public.announcement_receipts;
create policy "Users can view own announcement receipts" on public.announcement_receipts
  for select using (auth.uid() = user_id);
drop policy if exists "Users can insert own announcement receipt" on public.announcement_receipts;
create policy "Users can insert own announcement receipt" on public.announcement_receipts
  for insert with check (auth.uid() = user_id);

drop policy if exists "Users can view own ai usage events" on public.ai_usage_events;
create policy "Users can view own ai usage events" on public.ai_usage_events
  for select using (auth.uid() = user_id);

-- Ordinary clients only see published releases and active announcements.
drop policy if exists "Authenticated users can view releases" on public.app_releases;
drop policy if exists "Authenticated users can view published releases" on public.app_releases;
create policy "Authenticated users can view published releases" on public.app_releases
  for select using (status = 'published');
drop policy if exists "Authenticated users can view announcements" on public.announcements;
drop policy if exists "Authenticated users can view visible announcements" on public.announcements;
create policy "Authenticated users can view visible announcements" on public.announcements
  for select using (
    published_at <= now()
    and (expires_at is null or expires_at > now())
    and (target_platform is null or target_platform = 'all'
      or target_platform = current_setting('request.platform', true))
  );

-- No direct client access to administrative role assignments or audit logs.
revoke all on table public.admin_roles from anon, authenticated;
revoke all on table public.admin_audit_logs from anon, authenticated;
drop policy if exists "Admins can view admin roles" on public.admin_roles;
create policy "Admins can view admin roles" on public.admin_roles
  for select using (public.is_admin_user());
drop policy if exists "Admins can view audit logs" on public.admin_audit_logs;
create policy "Admins can view audit logs" on public.admin_audit_logs
  for select using (public.is_admin_user());

-- Existing application policy names are normalized to avoid leaving stale rules.
drop policy if exists "Only admins can manage models" on public.ai_model_configs;


-- Explicit Data API grants. RLS does not protect TRUNCATE, so never leave
-- broad default table privileges on the client roles for sensitive tables.
revoke all on table
  public.profiles,
  public.user_api_keys,
  public.ai_model_configs,
  public.user_devices,
  public.credit_accounts,
  public.credit_transactions,
  public.ai_usage_events,
  public.app_releases,
  public.announcements,
  public.announcement_receipts,
  public.admin_roles,
  public.admin_audit_logs
from public, anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (full_name, avatar_url) on table public.profiles to authenticated;
grant select on table public.ai_model_configs to authenticated;
grant select, insert, update, delete on table public.user_devices to authenticated;
grant select on table public.credit_accounts to authenticated;
grant select on table public.credit_transactions to authenticated;
grant select on table public.ai_usage_events to authenticated;
grant select on table public.app_releases to anon, authenticated;
grant select on table public.announcements to anon, authenticated;
grant select, insert on table public.announcement_receipts to authenticated;
-- user_api_keys and admin tables remain service-role / Edge Function only.
