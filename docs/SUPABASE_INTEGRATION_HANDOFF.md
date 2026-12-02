# Supabase Integration Handoff

**Purpose:** Step-by-step instructions for taking the repository's Supabase schema, RLS policies, and Edge Functions from source into a **development** Supabase project, then verifying them with real credentials.  
**Status in this workspace (2026-11-06):** The real Supabase project **`mldarhjhekcaunzabxvb`** (region `ap-south-1`, Mumbai) exists. Its public URL and publishable key are configured in `Website/.env` (gitignored). The Android/Web-only schema migration (`20261105104123_remove_windows_platform_support.sql`) and the updated `admin-releases`/`admin-announcements` Edge Functions are present in this repository and match the already-applied live state. All 10 functions bundle. No further migration or deployment is required for the Windows-removal scope; live Supabase/Gemini/TTS verification still requires the service-role key and Gemini key. Treat every live result below as **NOT VERIFIED** until you complete and record it.

> Never put a real service-role key, Gemini key, encryption key, database password, or signing secret in source control, chat, a client `.env`, an installer, or a screenshot.

## 1. What exists in this repository

| Component | Location | State |
|---|---|---|
| Initial/consolidated schema | `supabase/migrations/001_initial.sql` | Written; not executed here |
| Forward hardening migration | `supabase/migrations/002_stage_c_security_hardening.sql` | Written; not executed here |
| Edge Functions | `supabase/functions/*/index.ts` | Nine functions bundle with esbuild; not deployed |
| Shared server helpers | `supabase/functions/_shared/utils.ts` | Auth, admin check, AES-256-GCM key encryption, credit RPC wrapper |
| Supabase CLI config | `supabase/config.toml` | Local defaults only; no project ref or credentials |

### Tables

`profiles`, `user_api_keys`, `ai_model_configs`, `user_devices`, `credit_accounts`, `credit_transactions`, `ai_usage_events`, `app_releases`, `announcements`, `announcement_receipts`, `admin_roles`, `admin_audit_logs`.

### Edge Functions

`admin-announcements`, `admin-dashboard`, `admin-models`, `admin-releases`, `admin-users`, `credit-transaction`, `gemini-request`, `rewarded-ad`, `user-api-key`.

## 2. Trust boundaries

```
Website / Android client
  ├─ Supabase Auth (publishable key in client; user JWT)
  ├─ Direct reads permitted by RLS (models, own profile, own credits, published releases, visible announcements)
  └─ POST/GET to Edge Functions with Authorization: Bearer <user JWT>
        └─ Edge Function (service-role key only on the server)
             ├─ validates caller and admin role
             ├─ encrypts/decrypts user Gemini keys with API_ENCRYPTION_KEY
             ├─ calls Gemini with the user or server key
             └─ mutates credits only through the atomic SQL RPC
```

- The **publishable/anon key** is the only Supabase key that may appear in client code or build output.
- The **service-role key** belongs only in Supabase Edge Function secrets. It bypasses RLS by design.
- The **encryption key** belongs only in Supabase Edge Function secrets. It must decode to exactly 32 bytes.
- Admin UI visibility is not authorization. Every admin function calls `requireAdmin`, and RLS/grants restrict direct table access.

## 3. Prerequisites

| Tool | Purpose |
|---|---|
| Supabase account and a development project | Database, Auth, Edge Functions |
| Supabase CLI | Link project, push migrations, deploy functions, set secrets |
| Node.js 22+ | Generate the encryption key, build clients, run tests |
| A Gemini API key | Live text/TTS verification (user-supplied or optional server fallback) |
| `psql` or the Supabase SQL Editor | Inspect migration state and bootstrap the first admin |
| Email provider | Email/password sign-in (Android and website); Google/OAuth login removed |

Do not use a production project for first-run testing. Create a project whose name clearly identifies it as development.

## 4. Environment and secret matrix

| Variable | Where it belongs | Exposed to clients? | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | `Website/.env` | Yes, at build time | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `Website/.env` | Yes, at build time | Anon/publishable key |
| `VITE_FUNCTIONS_BASE_URL` | `Website/.env` | Yes | Optional; falls back to the project URL |
| `SUPABASE_URL` | Edge Function environment | No | Normally provided by Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Function secrets | **No** | Never in a client `.env` |
| `API_ENCRYPTION_KEY` | Edge Function secrets | **No** | Base64 of exactly 32 random bytes |
| `GEMINI_API_KEY` | Edge Function secrets | **No** | Optional server fallback; user keys take precedence |
| `ADMOB_APP_ID`, `ADMOB_REWARDED_AD_UNIT_ID` | Android/Gradle and provider dashboard | No | Not configured; rewarded ads are not active |

The website only needs the two `VITE_` values. It does **not** need a service-role key or an encryption key. Android configuration (when implemented) belongs in Gradle/`local.properties` and also never contains server secrets.

## 5. Setup sequence

### Step 1 — Create and record the development project

The project **`mldarhjhekcaunzabxvb`** (region `ap-south-1`) already exists and is referenced throughout this repository's client `.env` files. Record credentials outside the repository. Do not paste keys into source.

```powershell
supabase login
Set-Location supabase
supabase link --project-ref mldarhjhekcaunzabxvb
```

If the CLI asks for a database password, keep it in your local password manager, not in a file in this repository.

### Step 2 — Choose exactly one migration path

The repository has two SQL files for two different starting states.

| Starting state | Apply | Why |
|---|---|---|
| Empty new database | `001_initial.sql` only | It is the consolidated current schema, including RLS and grants |
| Existing database that already recorded an **older** version of `001` | `002_stage_c_security_hardening.sql` | It upgrades the old schema in place and re-applies hardened policies |
| Unsure | Stop and inspect | Do not run both files blindly |

Useful inspection queries in the SQL Editor:

```sql
-- Does the project already have the core schema?
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;

-- Does the current contract column exist?
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'ai_model_configs'
order by ordinal_position;

-- Is RLS enabled everywhere exposed through the Data API?
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relkind = 'r'
order by relname;
```

**Fresh project**

Run `001_initial.sql` in the SQL Editor, or apply it through the CLI. The file is written to be safe to re-run for its table/index/policy statements.

**Existing project that applied the older 001**

Review `002_stage_c_security_hardening.sql` first. It validates historical constraints and will stop rather than silently preserve invalid legacy credit data. Back up the project, then apply it once. Do not edit the file to bypass a failed validation without understanding the rows that caused it.

After applying, verify:

```sql
-- RLS must be true for every client-exposed table.
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relkind = 'r'
order by relname;

-- Policies must exist for the owner-scoped tables.
select schemaname, tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- The atomic credit RPC must be executable only by the service role.
select grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'apply_credit_transaction';
```

### Step 3 — Configure Auth

In **Authentication > Providers**:

1. Enable Email provider. Clients use `signInWithPassword` and `signUp`.
2. Decide whether email confirmation is required. If it is enabled, a new account has no session until the address is verified; clients report this state.
3. Google/OAuth providers are disabled (product scope is email/password only). Enable Email, signup, and email confirmation (see §5.4 for the required hosted settings).
4. Set the Site URL to the actual website origin for the deployed environment. Use localhost for local testing.

The signup trigger `handle_new_auth_user` creates the profile, zero-balance credit account, and login-time backfill. A failed provisioning step should fail signup rather than leave a half-created account. Verify this with a real signup.

### Step 3.5 — Hosted Auth settings (email/password-only) — REQUIRED BEFORE PUBLIC RELEASE

These Dashboard actions have **not** been applied from the repository (no Management API token available). Perform them in the Supabase Dashboard for project `mldarhjhekcaunzabxvb`:

**Authentication > Providers**
- Email: **ENABLED**.
- Google and all other social providers: **DISABLED** (product scope).
- Phone: disabled; Anonymous sign-ins: disabled.

**Authentication > URL Configuration**
- Site URL: the real production HTTPS website origin (not yet established).
- Add exact redirect URLs: `<origin>/auth/confirm`, `<origin>/auth/reset-password`. No wildcards.

**Authentication > Email Templates**
- Confirmation template: branded email; the confirmation link must be the HTTPS site URL (token-hash route) — do not point the app at a raw API URL. Suggested subject: "Confirm your Tornado Video Editor account".
- Reset password template: branded email; recovery link to `https://<production-origin>/auth/reset-password?token_hash={{ .TokenHash }}&type=recovery` (verify template variable names in the current Supabase docs). Suggested subject: "Reset your Tornado Video Editor password".

**Authentication > SMTP**
- Built-in testing mailer is NOT sufficient for public users. Configure custom SMTP (owner-supplied verified sender, host/port/username/password entered directly in the Dashboard — never in the repository). No paid/third-party provider is registered on the owner's behalf.

**Authentication > Password policy**
- Minimum password length ≥ 8 (matches client validation).

### Live reconciliation note (2026-12-02)
The live project reports migration `20261201055257_rewarded_ad_attempts_atomic_verification` applied and functions `rewarded-ad` v3, `admob-ssv-callback` v1, `admin-audit-logs` v1, `gemini-request` v4 active. The local tree contains the equivalent rewarded-attempt migration and function sources; exact live-vs-local source reconciliation requires `supabase db pull` / `supabase functions download` with authorized CLI access (not available in this environment). Do not blindly re-apply the older rewarded-attempt migration to the live project.

### Step 4 — Bootstrap the first administrator

The repository deliberately does **not** hardcode an administrator email and does not promote the first caller automatically.

1. Create a user through the website or Android sign-up flow.
2. Find that user's UUID in **Authentication > Users** (or `select id, email from auth.users;`).
3. Insert the role through a reviewed SQL operation as the project owner:

```sql
insert into public.admin_roles (user_id, role, granted_by)
values ('<USER_UUID>'::uuid, 'admin', null)
on conflict (user_id) do update set role = excluded.role;

insert into public.admin_audit_logs (admin_user_id, action, target_table, target_id, after_value)
values ('<USER_UUID>'::uuid, 'bootstrap_admin', 'admin_roles', '<USER_UUID>'::uuid,
        jsonb_build_object('role', 'admin'));
```

Replace `<USER_UUID>` locally. Do not commit the filled statement. Record who granted the role and why in your operations log.

Verify that a normal signed-in user receives a denial from `admin-dashboard` and that the administrator receives data.

### Step 5 — Set Edge Function secrets

Generate a 32-byte base64 key locally:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

The repository provides a helper that sets the secrets from your environment without writing them into the repository:

```powershell
# 1. Generate the encryption key once and store it in a protected local file:
node -e "const k=require('crypto').randomBytes(32).toString('base64'); require('fs').writeFileSync(process.env.USERPROFILE + '\\tornado-encryption-key.txt', k, {mode:0o600})"

# 2. Provide the service-role key and optional Gemini key as environment variables,
#    then run:
supabase\scripts\set-secrets.cmd mldarhjhekcaunzabxvb "%USERPROFILE%\tornado-encryption-key.txt"
```

Or set them manually with `supabase secrets set …`. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are normally injected by the Supabase Edge Runtime. Confirm in the dashboard that they are present; do not add a service-role key to a `.env` file in this repository.

**Key-rotation warning:** `user_api_keys` stores ciphertext encrypted with `API_ENCRYPTION_KEY`. Changing that secret makes existing rows undecryptable. Plan a decrypt/re-encrypt migration or require users to re-enter their keys before rotating.

### Step 6 — Deploy the Edge Functions

Deploy all ten functions from the `supabase\` directory (or use the bundled helper):

```powershell
supabase\scripts\deploy-functions.cmd mldarhjhekcaunzabxvb
```

Manual equivalent:

```powershell
Set-Location supabase
$functions = @(
  'admin-announcements','admin-audit-logs','admin-dashboard','admin-models','admin-releases',
  'admin-users','admob-ssv-callback','credit-transaction','gemini-request','rewarded-ad','user-api-key'
)
foreach ($name in $functions) {
  supabase functions deploy $name --project-ref mldarhjhekcaunzabxvb
}
```

Notes:

- The clients send a user JWT in `Authorization`, so do not disable JWT verification just to make calls work.
- `_shared/utils.ts` is imported by the functions and is not deployed as a standalone function.
- Deployment downloads the Deno standard library import at runtime/build time; network access is required on the machine or CI runner.
- After deployment, check **Edge Functions > Logs** for missing-secret or import errors before testing the clients.

### Step 7 — Configure the clients

**Website**

```powershell
Copy-Item Website\.env.example Website\.env
```

Set:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
# Optional, only if functions are served from a different base:
# VITE_FUNCTIONS_BASE_URL=https://<project-ref>.supabase.co
```

**Android**

Android does not use a web `.env`. Configure Supabase/API values through Gradle/`local.properties` in a future implementation; never add secrets or a service-role key to Android resources.

**Android**

Android does not use a web `.env`. It has no implemented Supabase/Gemini flow in this revision. Do not add secrets or a service-role key to Android resources in an attempt to make it work; implement a proper user-authenticated flow first.

### Step 8 — Verify database provisioning and RLS

Use a dedicated test user, an admin user, and a second ordinary user. Record results outside the repo.

| Test | Expected |
|---|---|
| Sign up | `profiles` row and `credit_accounts` row with balance 0 are created |
| User reads own profile | Allowed |
| User updates `full_name` / `avatar_url` | Allowed |
| User attempts to change `suspended` or `email` | Denied / unchanged |
| User reads another user's profile, credits, transactions, usage | No rows / denied |
| User inserts or updates `credit_accounts` / `credit_transactions` | Denied by grants/RLS |
| User reads `user_api_keys` directly | Denied; only Edge Functions use the table |
| Ordinary user calls `admin-dashboard` | 403/generic denial |
| Admin calls `admin-dashboard` | Counts and lists returned |
| User reads `app_releases` | Only `status = 'published'` rows |
| User reads announcements | Only published, unexpired, matching-platform rows |
| User reads another user's announcements receipts | No rows |
| Admin model write | Allowed and recorded in `admin_audit_logs` |

### Step 9 — Validate the AI and credit path

1. Sign in in the app. Confirm the credit balance reads from `credit_accounts`.
2. Save a Gemini key via **Save key**. Confirm only a masked prefix is returned on the next read; the full key must never be returned.
3. Import at least one image or video.
4. Send a text editing request. Expected: one ledger debit for the configured model, one `ai_usage_events` row on success, and a validated editing plan saved locally.
5. Repeat with the **same** idempotency key (only possible with a custom client/test harness). Expected: no second debit; the request is rejected as already processed.
6. Simulate a provider failure (invalid key or disabled model). Expected: the debit is refunded through a separate `refund` ledger entry, and the UI says whether restoration was confirmed.
7. Generate a voiceover. Expected: credits = `max(1, ceil(characters / 1000 * rate))`, audio is returned as base64/WAV, and the amount is persisted only when the provider response validates.
8. Confirm failed requests do not leave a permanent debit.

The exact model IDs in `ai_model_configs` (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`) are the application contract, not proof from the provider. Verify each ID and the TTS request shape against the Gemini catalogue for the account you will use before enabling billing. If an ID is unavailable, correct `ai_model_configs` through the admin API rather than editing the client to invent a fallback.

### Step 9.5 — Rewarded ads (AdMob SSV)

See `docs/ADMOB_REWARDED_ADS.md` for the full callback contract. Required manual steps:

1. Apply `20261106120000_add_rewarded_ad_attempts.sql` and deploy `admob-ssv-callback` + `rewarded-ad`.
2. In the AdMob dashboard, enable **server-side verification** on the production rewarded ad unit and set the callback URL to `https://mldarhjhekcaunzabxvb.supabase.co/functions/v1/admob-ssv-callback`.
3. Use Google's SSV testing tool to send a signed test callback; confirm a `credit_transactions` row of type `reward_ad` (+10) and the attempt row flips to `verified`.
4. Verify negative cases: wrong ad unit, wrong reward, stale timestamp, duplicate `transaction_id`, unknown `custom_data`, invalid signature.

### Step 10 — Publish release metadata

The Downloads page reads `app_releases` where `status = 'published'`. Publish only artifacts you actually have.

- `download_url` must be an absolute `http:` or `https:` URL. The website now refuses to render other schemes.
- Provide the real file size and SHA-256 checksum.
- Use `status = 'draft'` while preparing, then publish.
- Do not publish placeholder versions or URLs.

Current local artifacts are unsigned. If you publish them, state that clearly in the release notes and expect SmartScreen/Android warnings.

## 6. Edge Function reference

| Function | Methods | Caller | Purpose |
|---|---|---|---|
| `user-api-key` | GET, POST, DELETE | Authenticated user | Store/read status/delete an AES-256-GCM-encrypted Gemini key |
| `gemini-request` | POST | Authenticated user | Reserve credits, call Gemini text/TTS, validate the editing plan/audio, refund failures |
| `credit-transaction` | GET, POST | Admin | List a user's ledger; grant/refund credits idempotently |
| `admin-dashboard` | GET | Admin | Counts, published releases, announcements, model configs |
| `admin-models` | GET/POST/PUT | Admin | Versioned model configuration changes |
| `admin-users` | GET/PUT | Admin | List users; suspend/reactivate accounts |
| `admin-releases` | GET/POST/PUT | Admin | List, create, update release metadata |
| `admin-announcements` | GET/POST/PUT | Admin | List, create, update announcements |
| `rewarded-ad` | GET, POST | Authenticated user | Reward status/daily limits; create a one-time SSV attempt (credits are only granted after SSV verification) |
| `admob-ssv-callback` | GET | Public (Google) | AdMob SSV callback; verifies ECDSA signature, ad unit, reward, attempt, and daily caps before granting 10 credits atomically |

Common behavior:

- All functions return JSON with `Cache-Control: no-store`.
- Authentication uses `Authorization: Bearer <Supabase user JWT>`.
- Admin functions verify `admin_roles` server-side; a client-supplied role is never trusted.
- Errors returned to clients are intentionally generic. Use Supabase function logs for diagnosis.
- CORS currently allows `*`. Authentication is header-based, not cookie-based. Tighten the allowed origin for production if your deployment model permits it.
- There is no distributed rate limiter in this revision. Add gateway/function-level rate limiting before exposing paid endpoints publicly.

## 7. Credit model

| Model | Capability | Default cost |
|---|---|---|
| `gemini-3.8-flash` | text | 3 credits/request |
| `gemini-3.6-flash` | text | 2 credits/request |
| `gemini-3.5-flash-lite` | text | 1 credit/request |
| `gemini-3.8-flash-tts` | TTS | 3 credits per 1,000 characters, rounded up, minimum 1 |
| `gemini-3.8-flash-lite-tts` | TTS | 2 credits per 1,000 characters, rounded up, minimum 1 |

The admin-editable `ai_model_configs.credit_cost` is the server source of truth. The helper defaults above mirror the seed values but are not a substitute for the database row.

Credit mutations are atomic in `apply_credit_transaction` with row locking and per-user idempotency. A request reserves credits before calling Gemini. A failed/timed-out/unusable response attempts a compensating `refund` entry keyed by a hash of the original idempotency key. If the refund cannot be confirmed, the client is told to contact support rather than being told the request was free.

## 8. Security checklist

- [ ] `VITE_` variables contain only the project URL and publishable key.
- [ ] No service-role key or encryption key exists in any file under the repository.
- [ ] `API_ENCRYPTION_KEY` decodes to exactly 32 bytes and is stored only in Supabase secrets.
- [ ] RLS is enabled on every client-exposed table.
- [ ] `user_api_keys`, `admin_roles`, and `admin_audit_logs` have no direct client grants.
- [ ] Admin role assignments were made through a reviewed operation and recorded.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is present in the function environment, not in a client build.
- [ ] Edge Function logs do not print tokens, keys, or full prompts.
- [ ] Release URLs are `http:`/`https:` and checksums are real.
- [ ] Rate limiting and abuse monitoring are added before public paid traffic.
- [ ] A backup/restore test has been performed before any live migration.

## 9. Troubleshooting

| Symptom | Likely cause | Action |
|---|---|---|
| Website says Supabase is not configured | Missing `Website/.env` or Vite variables | Copy `.env.example`, set values, restart the dev server/build |
| Android says Supabase is not configured | Supabase values not configured in the Android build | Configure the Supabase URL and publishable key in the Android build/`local.properties` |
| Sign-up succeeds but no profile/credits | Trigger missing or migration not applied | Check `on_auth_user_created_tornado`, function logs, and `handle_new_auth_user` |
| Sign-in says email not confirmed | Email confirmation enabled | Confirm the address or disable confirmation in development |
| Admin page always denies | No `admin_roles` row or wrong user | Insert the role for the correct UUID; check function logs |
| Admin function returns generic 500/403 | Missing service-role secret, DB error, or real authorization failure | Inspect Edge Function logs; do not paste secrets into chat |
| `No Gemini API key configured` | No saved user key and no server fallback | Save a key or set `GEMINI_API_KEY` in function secrets |
| `Server encryption key not configured` / base64 error | `API_ENCRYPTION_KEY` missing or not 32 bytes | Regenerate and set the secret; existing keys may need re-entry |
| `Model not available or disabled` | `ai_model_configs` row missing/disabled or model ID wrong | Check the table and provider catalogue |
| `Insufficient credits` | Balance below the configured cost | Grant credits through `credit-transaction` as an admin |
| TTS returns no audio | Provider rejected the model/request shape or returned another format | Inspect logs; verify the TTS model and request contract |
| `invalid editing plan` | Model returned prose/malformed JSON, or labels do not match assets | Retry with explicit labels; inspect the function log |
| Refund warning after failure | Compensating ledger entry could not be confirmed | Check the ledger; contact support/operator |
| Release download button disabled | `download_url` is missing or not `http:`/`https:` | Correct the release record |

## 10. Operations and rollback

- **Before migration:** take a backup or confirm point-in-time recovery. Review `002` constraint validation against legacy rows.
- **After migration:** keep the SQL output and a record of the applied file/hash. Do not re-run a forward migration blindly.
- **Function rollback:** redeploy the previous function source. The database schema may not be backwards-compatible; test in development first.
- **Credit ledger:** never delete ledger rows to "fix" a balance. Use an audited `admin_grant` or `refund` entry.
- **Encryption key rotation:** decrypt/re-encrypt `user_api_keys` in a controlled migration, or require users to re-save keys.
- **Release rollback:** set the release `status` to `superseded`/`paused` and publish the previous verified record. Do not silently replace a checksum.
- **Secret rotation:** rotate the Gemini server key and encryption key per your incident process; record the change outside the repo.

## 11. Remaining unverified items

The following are **not** proven by the repository's local checks:

1. Both migration files executing without error on the target PostgreSQL version.
2. RLS behavior with real anon/user/admin JWTs.
3. Signup trigger, backfill, and credit account provisioning.
4. Edge Function deployment, cold starts, Deno imports, and secret injection.
5. Live Gemini text/TTS calls, model availability, response parsing, and refunds.
6. Credit ledger idempotency under real concurrency.
7. Admin audit logging under real writes.
8. Release publishing and public Downloads rendering against real rows.
9. Email/Google authentication configuration and redirect URLs.
10. Rate limiting, abuse controls, and production CORS restrictions.

Complete `docs/TESTING.md`'s database/security checklist against the development project and record actual results. Until then, the integration is prepared, not verified.
