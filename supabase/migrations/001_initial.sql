-- Tornado Video Editor - Supabase initial schema
-- Apply this to your Supabase project (SQL Editor or `supabase db push`).
-- Row Level Security is enabled on every table exposed through the Data API.
-- This migration is idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users not null primary key,
  email text,
  full_name text,
  avatar_url text,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_api_keys
-- Encrypted user-supplied Gemini API keys. Ciphertext stored; key never returned.
-- ---------------------------------------------------------------------------
create table if not exists public.user_api_keys (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null default 'gemini',
  -- ciphertext; encryption key is held server-side (outside this database)
  encrypted_key text not null,
  iv_b64 text not null,       -- AES-GCM initialization vector (base64)
  key_prefix text,            -- first/last chars for UI display only
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- ---------------------------------------------------------------------------
-- ai_model_configs
-- Administrator-configured AI models. Model IDs configurable, never hardcoded
-- as verified-available.
-- ---------------------------------------------------------------------------
create table if not exists public.ai_model_configs (
  id uuid default gen_random_uuid() primary key,
  name text not null,                          -- friendly name, e.g. "Brain High"
  model_id text not null,                      -- actual identifier, e.g. "gemini-3.8-flash"
  capability text not null default 'text',     -- text | tts | image
  thinking boolean not null default false,     -- thinking setting where supported
  credit_cost integer not null default 1,      -- credits per billable request
  enabled boolean not null default true,
  fallback_model_id text,                      -- compatible fallback
  version integer not null default 1,          -- versioned configuration changes
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id)
);

-- Seed model configurations from the current official Gemini model catalogue.
-- INSERT only when the model ID is absent so re-running this migration does not
-- overwrite later administrator configuration.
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

-- ---------------------------------------------------------------------------
-- user_devices
-- ---------------------------------------------------------------------------
create table if not exists public.user_devices (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null,                      -- windows | android | web
  app_version text,
  device_id text,
  installed_at timestamptz not null default now(),
  last_seen_at timestamptz
);

-- ---------------------------------------------------------------------------
-- credit_accounts
-- One credit balance per user. Users cannot modify this directly.
-- ---------------------------------------------------------------------------
create table if not exists public.credit_accounts (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  balance integer not null default 0,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credit_accounts_balance_nonnegative_check check (balance >= 0),
  constraint credit_accounts_version_nonnegative_check check (version >= 0),
  unique (user_id)
);

-- Create a profile and zero-balance credit account in the same transaction as
-- Supabase Auth user creation. A failed provisioning step fails signup safely.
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

-- Backfill users that existed before this migration/trigger was installed.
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
-- credit_transactions
-- Immutable credit ledger. Atomic changes via database transactions.
-- ---------------------------------------------------------------------------
create table if not exists public.credit_transactions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id),
  type text not null,                          -- ai_request | voiceover | reward_ad | admin_grant | refund
  amount integer not null,                     -- positive = credit added, negative = debited
  balance_after integer not null,
  idempotency_key text,
  description text,
  created_at timestamptz not null default now(),
  constraint credit_transactions_amount_nonzero check (amount <> 0),
  constraint credit_transactions_type_valid check (type in ('ai_request', 'voiceover', 'reward_ad', 'admin_grant', 'refund'))
);
create index if not exists credit_transactions_user_id_idx on public.credit_transactions(user_id);
create unique index if not exists credit_transactions_user_idempotency_idx
  on public.credit_transactions(user_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists credit_transactions_created_at_idx on public.credit_transactions(created_at);

-- Atomic, idempotent credit mutation. Only service-role Edge Functions may call it.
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

  -- Re-check after waiting for the per-account row lock to serialize retries.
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
-- ai_usage_events
-- ---------------------------------------------------------------------------
create table if not exists public.ai_usage_events (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id),
  model_id text not null,
  capability text not null,
  success boolean not null,
  credits_charged integer not null default 0,
  error_code text,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_events_user_id_idx on public.ai_usage_events(user_id);

-- ---------------------------------------------------------------------------
-- app_releases
-- ---------------------------------------------------------------------------
create table if not exists public.app_releases (
  id uuid default gen_random_uuid() primary key,
  platform text not null,                      -- windows | android
  version text not null,
  status text not null default 'draft',        -- draft | staged | published | paused | superseded
  release_notes text,
  download_url text,
  file_size_bytes bigint,
  checksum_sha256 text,
  min_supported_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint app_releases_platform_valid check (platform in ('windows', 'android')),
  constraint app_releases_status_valid check (status in ('draft', 'staged', 'published', 'paused', 'superseded'))
);

-- ---------------------------------------------------------------------------
-- announcements
-- ---------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  message text not null,
  target_platform text,                        -- windows | android | all
  related_release uuid references public.app_releases(id),
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz,
  constraint announcements_platform_valid check (target_platform is null or target_platform in ('windows', 'android', 'all'))
);

-- ---------------------------------------------------------------------------
-- announcement_receipts
-- ---------------------------------------------------------------------------
create table if not exists public.announcement_receipts (
  id uuid default gen_random_uuid() primary key,
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz,
  unique (announcement_id, user_id)
);

-- ---------------------------------------------------------------------------
-- admin_roles
-- ---------------------------------------------------------------------------
create table if not exists public.admin_roles (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'admin',          -- admin | super_admin
  granted_at timestamptz not null default now(),
  granted_by uuid references public.profiles(id),
  unique (user_id),
  constraint admin_roles_role_valid check (role in ('admin', 'super_admin'))
);

-- RLS helper deliberately has no caller-supplied user ID, preventing users
-- from probing whether arbitrary account IDs have an administrative role.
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
-- admin_audit_logs
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit_logs (
  id uuid default gen_random_uuid() primary key,
  admin_user_id uuid references public.profiles(id),
  action text not null,
  target_table text,
  target_id uuid,
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_at_idx on public.admin_audit_logs(created_at);

-- ---------------------------------------------------------------------------
-- Row Level Security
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

-- ---------------------------------------------------------------------------
-- Policies: profiles
-- Users can view own profile. Users may update only non-privileged fields
-- (email, full_name, avatar_url) -- NOT suspended.
-- ---------------------------------------------------------------------------
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can update own non-privileged fields" on public.profiles;
create policy "Users can update own non-privileged fields"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Column-level grants are the actual boundary: users may edit only their
-- display name/avatar, never email (auth-owned), suspension, or identity fields.
revoke update on table public.profiles from anon, authenticated;
grant update (full_name, avatar_url) on table public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Policies: user_api_keys (own only; key never returned in full by client)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can manage own api keys" on public.user_api_keys;
-- API-key ciphertext is accessed only through the authenticated Edge Function.
-- Clients cannot read, write, or delete these rows directly.
revoke all on table public.user_api_keys from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Policies: ai_model_configs (read for authenticated, write via SECURITY DEFINER)
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated users can view models" on public.ai_model_configs;
create policy "Authenticated users can view models"
  on public.ai_model_configs for select
  using (auth.role() = 'authenticated');

drop policy if exists "Only admins can manage models" on public.ai_model_configs;
-- No client-side write policy: model changes are validated by admin Edge Functions.

-- ---------------------------------------------------------------------------
-- Policies: user_devices (own only)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can manage own devices" on public.user_devices;
create policy "Users can manage own devices"
  on public.user_devices for all
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Policies: credit_accounts (read own only; writes via server-side only)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can view own credit account" on public.credit_accounts;
create policy "Users can view own credit account"
  on public.credit_accounts for select
  using (auth.uid() = user_id);
-- No insert/update/delete policy for clients: credit changes are server-side
-- via Edge Functions using the service-role key.

-- ---------------------------------------------------------------------------
-- Policies: credit_transactions (read own only)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can view own credit transactions" on public.credit_transactions;
create policy "Users can view own credit transactions"
  on public.credit_transactions for select
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Policies: ai_usage_events (read own only)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can view own ai usage events" on public.ai_usage_events;
create policy "Users can view own ai usage events"
  on public.ai_usage_events for select
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Policies: app_releases
-- Public (authenticated) users may view only PUBLISHED releases.
-- Draft/staged/paused/superseded are hidden from ordinary users.
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated users can view releases" on public.app_releases;
create policy "Authenticated users can view published releases"
  on public.app_releases for select
  using (status = 'published');

-- ---------------------------------------------------------------------------
-- Policies: announcements
-- Visible only if published and (not expired) and matches target platform or 'all'.
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated users can view announcements" on public.announcements;
create policy "Authenticated users can view visible announcements"
  on public.announcements for select
  using (
    published_at <= now()
    and (expires_at is null or expires_at > now())
    and (target_platform is null or target_platform = 'all' or target_platform = current_setting('request.platform', true))
  );

-- ---------------------------------------------------------------------------
-- Policies: announcement_receipts (own only)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can view own announcement receipts" on public.announcement_receipts;
create policy "Users can view own announcement receipts"
  on public.announcement_receipts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own announcement receipt" on public.announcement_receipts;
create policy "Users can insert own announcement receipt"
  on public.announcement_receipts for insert
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Policies: admin_roles / admin_audit_logs (admins only via SECURITY DEFINER)
-- ---------------------------------------------------------------------------
drop policy if exists "Admins can view admin roles" on public.admin_roles;
create policy "Admins can view admin roles"
  on public.admin_roles for select
  using (public.is_admin_user());

drop policy if exists "Admins can view audit logs" on public.admin_audit_logs;
create policy "Admins can view audit logs"
  on public.admin_audit_logs for select
  using (public.is_admin_user());

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
-- 1. Privileged writes (credit transactions, model changes, releases, user
--    suspension) must go through Supabase Edge Functions using the service
--    role key, never directly from the client.
-- 2. Bootstrap: create the first administrator via a secure, audited procedure
--    (see docs/DEVELOPMENT_GUIDE.md). Never auto-admin the first caller or a
--    user-provided email.
-- 3. Enable Google sign-in in Authentication > Providers.
-- 4. The `is_admin_user()` SECURITY DEFINER function avoids recursive RLS on
--    admin_roles. Its search_path is fixed to prevent trojan-table attacks.
-- ---------------------------------------------------------------------------
-- Explicit Data API grants. RLS does not protect TRUNCATE, so sensitive tables
-- must not retain broad default table privileges on anon/authenticated roles.
-- ---------------------------------------------------------------------------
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
