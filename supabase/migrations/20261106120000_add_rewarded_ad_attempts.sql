-- Tornado Video Editor — rewarded-ad attempt tracking for AdMob SSV.
-- Server-side verification requires one-time, user-bound attempts so a client
-- (or a replaying attacker) cannot mint credits from an ad callback alone.

create table if not exists public.rewarded_ad_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- Mirrors the custom_data string passed to AdMob SSV. Random UUID: opaque,
  -- unguessable, single-use.
  attempt_key text not null,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'expired', 'rejected')),
  ad_unit_id text,
  ssv_transaction_id text,
  reward_amount integer not null default 10 check (reward_amount > 0 and reward_amount <= 1000),
  reward_item text not null default 'credits',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  verified_at timestamptz,
  -- A granted reward is final; duplicate SSV transactions are rejected by this
  -- unique constraint before any credit mutation runs.
  constraint rewarded_ad_attempts_ssv_tx_unique unique (ssv_transaction_id)
    where ssv_transaction_id is not null
);

create unique index if not exists rewarded_ad_attempts_user_key_idx
  on public.rewarded_ad_attempts(user_id, attempt_key);

create index if not exists rewarded_ad_attempts_user_created_idx
  on public.rewarded_ad_attempts(user_id, created_at);

create index if not exists rewarded_ad_attempts_status_created_idx
  on public.rewarded_ad_attempts(status, created_at);

-- RLS: a user can read their own attempts (status/pending UI). All writes are
-- performed by the service-role Edge Functions.
alter table public.rewarded_ad_attempts enable row level security;

drop policy if exists "Users can view own rewarded ad attempts" on public.rewarded_ad_attempts;
create policy "Users can view own rewarded ad attempts"
  on public.rewarded_ad_attempts for select
  using (auth.uid() = user_id);

revoke all on table public.rewarded_ad_attempts from public, anon, authenticated;
grant select on table public.rewarded_ad_attempts to authenticated;

-- ---------------------------------------------------------------------------
-- Atomic rewarded-ad credit grant with per-user daily limit enforcement.
-- Serializes per user via the credit-account row lock inside
-- apply_credit_transaction, so concurrent SSV callbacks cannot exceed the
-- daily caps. Idempotent on the idempotency key.
-- ---------------------------------------------------------------------------
create or replace function public.apply_rewarded_ad_credit(
  p_user_id uuid,
  p_amount integer,
  p_idempotency_key text,
  p_description text default null,
  p_max_ads_per_day integer default 6,
  p_max_ad_credits_per_day integer default 60,
  p_timezone text default 'America/Los_Angeles'
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  v_day_start timestamptz;
  v_ads_today integer;
  v_credits_today integer;
  v_result jsonb;
begin
  if p_user_id is null or p_amount is null or p_amount <= 0 then
    raise exception 'Invalid rewarded-ad credit arguments' using errcode = '22023';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or length(p_idempotency_key) > 200 then
    raise exception 'Invalid idempotency key' using errcode = '22023';
  end if;

  -- America/Los_Angeles wall-clock midnight as a timestamptz.
  v_day_start := ((now() at time zone p_timezone)::date::timestamp) at time zone p_timezone;

  select count(*), coalesce(sum(amount), 0)
    into v_ads_today, v_credits_today
    from public.credit_transactions
   where user_id = p_user_id
     and type = 'reward_ad'
     and created_at >= v_day_start;
  if v_ads_today >= p_max_ads_per_day then
    return jsonb_build_object('success', false, 'error', 'daily_ad_limit_reached');
  end if;
  if v_credits_today + p_amount > p_max_ad_credits_per_day then
    return jsonb_build_object('success', false, 'error', 'daily_ad_credit_limit_reached');
  end if;

  select * into v_result from public.apply_credit_transaction(
    p_user_id, p_amount, 'reward_ad', p_idempotency_key, p_description
  );
  return v_result;
end;
$$;
revoke all on function public.apply_rewarded_ad_credit(uuid, integer, text, text, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.apply_rewarded_ad_credit(uuid, integer, text, text, integer, integer, text)
  to service_role;
