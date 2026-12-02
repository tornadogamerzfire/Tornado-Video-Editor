# Development Guide

## Prerequisites

| Tool | Minimum | Notes |
|------|---------|-------|
| Node.js | 22 LTS | Website build/test toolchain; check `node --version` |
| npm | bundled | Check `npm --version` |
| Git | any recent | Check `git --version` |
| Java JDK | 17 | Android only |
| Android SDK | platform 34 + build tools 34 | Android only; set `ANDROID_SDK_ROOT` |

## First-time setup

```cmd
cd Tornado-Video-Editor
copy Website\.env.example Website\.env
```

### Website
```cmd
cd Website
npm ci
```

### Android application
```cmd
cd "Android Application"
.\gradlew --version
```

## Supabase setup

The repository is configured for project **`mldarhjhekcaunzabxvb`** (`ap-south-1`); `Website/.env` already contains the public URL and publishable key. Remaining steps:

1. Link the Supabase CLI to the development project: `supabase link --project-ref mldarhjhekcaunzabxvb` (from `supabase/`).
2. Configure and use a **development-only** Supabase project. Do not run migrations against production without explicit approval. For a fresh project, apply `001_initial.sql` and `20261105104123_remove_windows_platform_support.sql` (Android/Web-only platform constraints; already applied to the live project). `002_stage_c_security_hardening.sql` only upgrades databases that recorded the older `001`. Review the remote migration history before applying anything. Once the CLI is linked to the designated development project, use `supabase db push`; never assume the linked project is non-production.
3. Authentication is email/password only. In Authentication > Providers ensure Email is enabled and Google/other social providers are disabled. Confirm "Allow new users to sign up" and "Confirm email" are enabled (recommended security default).
4. Bootstrap the first administrator through a reviewed, audited database operation (`supabase/scripts/bootstrap-admin.sql.template`) in the development project. The current code does not automatically promote an email or the first caller. Do not hardcode administrator emails in source.
5. Set Edge Function secrets (`API_ENCRYPTION_KEY`, optional `GEMINI_API_KEY`, and the injected service-role key) using `supabase/scripts/set-secrets.cmd mldarhjhekcaunzabxvb <secrets-file>`. Keep them in Supabase Function Secrets only, never in any `VITE_` variable.
6. Deploy the Edge Functions with `supabase/scripts/deploy-functions.cmd mldarhjhekcaunzabxvb` (11 functions, including `admob-ssv-callback`).
7. If the schema changes, regenerate the client database types from `supabase/database.types.ts` with `tools/sync-db-types.cmd`.

## Gemini setup

1. Get an API key from https://aistudio.google.com/apikey
2. In the app (after sign-in), open Settings > AI and enter your key. It is stored encrypted server-side.
3. Alternatively, an administrator can configure model entries in the admin panel (`ai_model_configs` table): friendly name, model ID, credit cost, enabled flag, thinking setting.
4. Verify the intended model IDs against https://ai.google.dev/gemini-api/docs/models before enabling billing.

## Running

### Website (dev)
```cmd
Website\Website Run.bat
# or:
cd Website && npm run dev
```
Local URL reported by Vite (typically http://localhost:5173).

### Website (production build)
```cmd
Website\Website Build.bat
# or:
cd Website && npm run build
```

### Website tests
```cmd
Website\Website Test.bat
# or:
cd Website && npm run test
```

### Android application
```cmd
"Android Application\Run Development.bat"
"Android Application\Converter app.bat"
"Android Application\Test Application.bat"
```

## Adding a new model configuration

1. Admin panel > AI Models > Add model.
2. Enter friendly name, actual model ID (verified against Gemini docs), capability metadata, thinking setting, credit cost, fallback model.
3. Save. Change is versioned and written to `admin_audit_logs`.
4. The Android app loads enabled models from `ai_model_configs` via Supabase (RLS: read for authenticated users; write for admins only).

## Testing

Run each suite from its folder:
```cmd
Website\Website Test.bat
"Android Application\Test Application.bat"
```
Tests requiring external credentials, devices, emulators, or a live Supabase project report the missing prerequisite explicitly; they are not faked.

## Code style

- TypeScript strict mode for all JS/TS.
- Kotlin with Android Studio conventions.
- Commits: conventional messages where practical.
- No secrets in source; `.env` files are gitignored.
