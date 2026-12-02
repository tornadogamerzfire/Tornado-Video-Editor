# Supabase Database Specification

**Project:** Tornado Video Editor  
**Status:** Local implementation specification; matches the live project state for the Android/Web platform scope (2026-11-06)  
**Canonical source:** `supabase/`

This document describes the database contract implemented by the local SQL
migrations and Edge Functions. It is intended to be supplied to the operator
who will configure a development Supabase project. Do not copy real keys,
database passwords, or populated environment files into this repository.

## 1. Deployment units

| Unit | Path | Purpose |
|---|---|---|
| Initial schema | `supabase/migrations/001_initial.sql` | Empty-project schema, seed models, triggers, RLS, grants |
| Forward hardening | `supabase/migrations/002_stage_c_security_hardening.sql` | Upgrade path for installations with an older `001` |
| Android/Web platform support | `supabase/migrations/20261105104123_remove_windows_platform_support.sql` | Removes Windows platform values from `user_devices`, `app_releases`, and `announcements` constraints; already applied to the live project |
| Rewarded-ad attempts (AdMob SSV) | `supabase/migrations/20261106120000_add_rewarded_ad_attempts.sql` | `rewarded_ad_attempts` table + atomic `apply_rewarded_ad_credit` RPC with daily caps |
| CLI configuration | `supabase/config.toml` | Local Supabase CLI defaults; contains no project ref or credentials |
| Edge Functions | `supabase/functions/` | Authenticated server-side operations |

Apply the migrations in order for a fresh project:

1. `001_initial.sql`.
2. `20261105104123_remove_windows_platform_support.sql` (Android/Web-only platform constraints).
3. `002_stage_c_security_hardening.sql` only upgrades databases that recorded the older `001`; review before applying. Do not reapply the Windows-removal migration to production — it is already applied there.

## 2. Authentication and ownership

Supabase Auth owns credentials and the canonical user UUID in `auth.users`.
The `public.profiles.id` column is the one-to-one profile reference to
`auth.users.id`. The `handle_new_auth_user` trigger provisions a profile and a
zero-balance credit account after signup, and the migration backfills users
created before the trigger existed.

The client uses:

- Email/password signup and sign-in.
- Email/password sign-in (Google/OAuth login removed from product scope).
- Authenticated user JWTs in the `Authorization: Bearer <JWT>` header for Edge
  Functions.

The first administrator must be assigned through a reviewed SQL operation by
the project owner. No email address or first-caller auto-promotion is embedded
in the schema.

## 3. Tables and relationships

| Table | Important columns | Ownership / purpose |
|---|---|---|
| `profiles` | `id`, `email`, `full_name`, `avatar_url`, `suspended` | One row per Auth user; users can read their own row and update only display fields |
| `user_api_keys` | `user_id`, `provider`, `encrypted_key`, `iv_b64`, `key_prefix` | Encrypted Gemini keys; direct client grants are revoked |
| `ai_model_configs` | `model_id`, `capability`, `thinking`, `credit_cost`, `enabled`, `version` | Admin-managed model catalogue |
| `user_devices` | `user_id`, `platform`, `app_version`, `device_id`, `last_seen_at` | Per-user device registration |
| `credit_accounts` | `user_id`, `balance`, `version` | One account per user; balance is non-negative |
| `credit_transactions` | `user_id`, `type`, `amount`, `balance_after`, `idempotency_key` | Append-only ledger; positive grants and negative usage charges |
| `ai_usage_events` | `user_id`, `model_id`, `capability`, `success`, `credits_charged`, `error_code` | Usage/audit telemetry without storing prompts or media |
| `app_releases` | `platform`, `version`, `status`, `download_url`, `checksum_sha256` | Published download metadata |
| `announcements` | `title`, `message`, `target_platform`, `related_release` | Time-bounded product notices |
| `announcement_receipts` | `announcement_id`, `user_id`, `read_at` | Per-user read state |
| `admin_roles` | `user_id`, `role`, `granted_by` | `admin` or `super_admin` role assignment |
| `admin_audit_logs` | `admin_user_id`, `action`, `target_table`, `target_id`, JSON snapshots | Administrative change history |

Foreign-key relationships:

```text
auth.users
  └─ profiles
       ├─ user_api_keys
       ├─ user_devices
       ├─ credit_accounts
       ├─ credit_transactions
       ├─ ai_usage_events
       ├─ admin_roles
       └─ admin_audit_logs.admin_user_id

app_releases
  └─ announcements.related_release

announcements + profiles
  └─ announcement_receipts
```

The schema includes indexes for user-owned ledgers, usage events, audit
timestamps, and the per-user idempotency key. Credit balances and transaction
types are constrained in SQL.

## 4. Database functions and trigger

### `public.handle_new_auth_user()`

`SECURITY DEFINER` trigger function on `auth.users`. It creates the profile and
credit account in the same signup transaction. Its search path is fixed to
`public, pg_temp`, and execution is revoked from `public`, `anon`, and
`authenticated`.

### `public.is_admin_user()`

Stable `SECURITY DEFINER` helper that checks only `auth.uid()` against
`admin_roles`. It accepts no caller-supplied UUID, preventing role probing and
avoiding recursive RLS checks. Only authenticated callers receive execute
privilege.

### `public.apply_credit_transaction(...)`

Signature:

```sql
public.apply_credit_transaction(
  p_user_id uuid,
  p_amount integer,
  p_type text,
  p_idempotency_key text,
  p_description text default null
) returns jsonb
```

The function locks the user's credit-account row, rejects invalid transaction
types/signs and insufficient balances, applies the balance change, and writes
the ledger row atomically. Reusing the same `(user_id, idempotency_key)` with
the same details returns the original transaction instead of charging twice.
Execution is revoked from `public`, `anon`, and `authenticated` and granted
only to `service_role`.

## 5. RLS and Data API privileges

RLS is enabled on all twelve public tables.

| Resource | Ordinary authenticated user | Anonymous user | Privileged path |
|---|---|---|---|
| Own profile | Select; update `full_name`, `avatar_url` only | None | Auth/Edge Functions |
| API-key rows | No direct access | None | `user-api-key` |
| Model configs | Select enabled/configured rows | None | Admin Edge Function writes |
| Own devices | Select/insert/update/delete own rows | None | Client or device function |
| Own credit account | Select own row | None | Credit RPC |
| Own credit ledger | Select own rows | None | Credit RPC / admin function |
| Own usage events | Select own rows | None | `gemini-request` |
| Releases | Select published rows | Select published rows | Admin release function |
| Announcements | Select visible, current rows | Select visible, current rows | Admin announcement function |
| Announcement receipts | Select/insert own rows | None | Client |
| Admin roles | Select only when caller is already an admin | None | Reviewed bootstrap / owner |
| Admin audit logs | Select only when caller is already an admin | None | Edge Functions/service role |

Direct client insert/update/delete privileges are revoked for credit tables,
API-key storage, admin tables, and model configuration. Administrative writes
are performed by Edge Functions using the service-role client after a user JWT
and server-side role check have succeeded.

The announcement policy supports `null` and `all` targets plus the
`request.platform` setting. Clients that need platform-specific announcements
must set that request context through the chosen server/API path; otherwise
only global announcements are visible.

## 6. Seed model contract

The initial migration inserts these rows only when the model ID is absent:

| Model ID | Capability | Default cost |
|---|---|---:|
| `gemini-3.8-flash` | text | 3 |
| `gemini-3.6-flash` | text | 2 |
| `gemini-3.5-flash-lite` | text | 1 |
| `gemini-3.8-flash-tts` | tts | 3 per 1,000 characters |
| `gemini-3.8-flash-lite-tts` | tts | 2 per 1,000 characters |

These IDs are application configuration, not proof that the provider account
currently exposes them. Verify availability before enabling paid traffic.

## 7. Edge Functions

All functions require a Bearer JWT unless explicitly noted. They return
`Cache-Control: no-store`, validate JSON inputs, and use generic client errors.

| Function | Methods | Authorization | Responsibility |
|---|---|---|---|
| `user-api-key` | GET/POST/DELETE | Authenticated user | Encrypt, mask, rotate, and delete the user's Gemini key |
| `gemini-request` | POST | Authenticated user | Validate model/request, reserve credits, call Gemini, validate plan/audio, record usage, refund failures |
| `credit-transaction` | GET/POST | Admin | Inspect a user's ledger and issue audited grant/refund transactions |
| `rewarded-ad` | POST | Authenticated user | Reserved reward endpoint; grants remain disabled until provider verification |
| `admin-dashboard` | GET | Admin | Return admin counts and published/configured data |
| `admin-models` | GET/POST/PUT | Admin | Manage versioned model configuration |
| `admin-users` | GET/PUT | Admin | List users and suspend/reactivate accounts |
| `admin-releases` | GET/POST/PUT | Admin | Manage release metadata |
| `admin-announcements` | GET/POST/PUT | Admin | Manage announcements |

`_shared/utils.ts` is imported code, not a separately deployed function. It
holds server-only Supabase access, authorization, AES-256-GCM key handling,
credit RPC calls, and response helpers.

## 8. Required secrets and client variables

Client-visible build variables:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_FUNCTIONS_BASE_URL   # Website optional override
```

Supabase Edge Function secrets:

```text
SUPABASE_URL                  # normally injected by Supabase
SUPABASE_SERVICE_ROLE_KEY    # server only
API_ENCRYPTION_KEY           # base64 encoding of exactly 32 random bytes
GEMINI_API_KEY               # optional server fallback
```

`API_ENCRYPTION_KEY` must never be exposed to a client. Rotating it without a
decrypt/re-encrypt operation makes existing `user_api_keys` ciphertext
unreadable. No storage bucket is currently required: media remains local and
is not uploaded automatically. Add buckets and ownership policies only after a
separate product decision for cloud media or export storage.

## 9. Deployment and verification

From the repository root, use the root `supabase/` directory:

```powershell
supabase login
Set-Location supabase
supabase link --project-ref <development-project-ref>
supabase db push

$functions = @(
  'admin-announcements','admin-dashboard','admin-models','admin-releases',
  'admin-users','credit-transaction','gemini-request','rewarded-ad','user-api-key'
)
foreach ($name in $functions) {
  supabase functions deploy $name --project-ref <development-project-ref>
}

supabase secrets set API_ENCRYPTION_KEY=<base64-32-byte-key> `
  --project-ref <development-project-ref>
supabase secrets set GEMINI_API_KEY=<optional-provider-key> `
  --project-ref <development-project-ref>
```

Run the deployment commands from `supabase\`. The client application remains
under `Website\` (and `Android Application\` for the mobile client), but the
backend source is kept at the repository root.

Before production use, verify with separate ordinary-user, second-user, and
admin accounts:

1. Signup creates exactly one profile and zero-balance credit account.
2. Users can read/update only their own permitted profile fields.
3. Users cannot read API-key ciphertext or mutate credit balances/ledgers.
4. Admin functions reject ordinary users and write audit rows for changes.
5. Published releases and visible announcements are the only public rows.
6. Repeated credit requests with one idempotency key do not double-charge.
7. Provider failures produce a compensating refund or an explicit operator
   warning, never a success-shaped response.
8. Gemini text and TTS responses are validated with real provider credentials.

Migration execution, RLS behavior, Edge Function deployment, rate limiting,
provider availability, and live Gemini/TTS behavior remain **NOT VERIFIED** in
this workspace.
