# Deployment

## Website (static hosting)

The website is a Vite static build (`npm run build` → `dist/`). Deploy `dist/` to any static host:
- Vercel, Netlify, GitHub Pages, Cloudflare Pages, Firebase Hosting, or an S3 bucket + CDN.

No traditional web server is required.

### Configuration values
- Public (safe in the build): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Secret: never include Supabase service-role keys or Gemini API keys in the static build. Privileged operations use Supabase Edge Functions with secrets stored in the Supabase Dashboard (not in the repo).

### Release information on the Downloads page
Release metadata (platform, version, status, notes, URL, size, checksum) comes from `app_releases` rows with `status = 'published'` and `platform = 'android'`. Only releases that exist are shown; no fake version numbers.

## Android application

Build the release APK with `Android Application\Converter app.bat`. Artifact copied to `Application/Android/`.
- Sign with a locally generated keystore; never embed passwords in `build.gradle` or source.
- Distribute via your chosen channel; document the SHA-256 checksum.

## Supabase

- Project ref: `mldarhjhekcaunzabxvb` (region `ap-south-1`). Public URL + publishable key live in `Website/.env` (gitignored).
- Apply migrations via Supabase CLI or Dashboard SQL Editor. Use `001_initial.sql` for a fresh project, then `20261105104123_remove_windows_platform_support.sql` (applies the Android/Web-only platform constraints) and `20261106120000_add_rewarded_ad_attempts.sql` (rewarded-ad attempts + atomic capped credit RPC). `002_stage_c_security_hardening.sql` only upgrades databases that recorded the older `001`.
- Configure Auth providers (Email enabled; Google optional) in the Supabase Dashboard.
- Store Edge Function secrets (service-role key, `API_ENCRYPTION_KEY`, optional default Gemini key) using `supabase/scripts/set-secrets.cmd` — never in the repo.
- Deploy all eleven Edge Functions (including `admin-audit-logs` and `admob-ssv-callback`) with `supabase/scripts/deploy-functions.cmd`; verify with `tools/check-edge-functions.mjs` before deploying.
- Database backups: use Supabase's built-in backups; document point-in-time recovery for the credit ledger.

### Verified live status (2026-11-28, read-only probes)

| Endpoint | Status |
|---|---|
| Auth `POST /auth/v1/token?grant_type=password` | Reachable; email/password enabled (dummy credentials correctly rejected `invalid_credentials`) |
| `rewarded-ad`, `admin-users`, `gemini-request` functions | Deployed (401 without auth header — JWT enforced) |
| `admob-ssv-callback` function | **NOT deployed (404)** — must be deployed before AdMob SSV can grant credits |
| Migration `20261106120000_add_rewarded_ad_attempts.sql` | **Unverified** — needs operator to apply (or confirm applied) |
| AdMob dashboard SSV URL | **Requires manual configuration** — callback `https://mldarhjhekcaunzabxvb.supabase.co/functions/v1/admob-ssv-callback` must be registered on the production rewarded ad unit |

## Data retention & diagnostics

- Diagnostic logs must not contain secrets, API keys, or full user media paths (use redacted project IDs).
- Retention policy: keep admin audit logs; purge temporary render files after job completion or failure.
- User account deletion: removes profile and linked metadata per the privacy policy; local media on the device is the user's responsibility (documented).
