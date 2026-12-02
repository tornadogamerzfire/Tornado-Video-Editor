# Tornado Video Editor

AI-assisted video editor for **Android**, with a React website (public pages + admin panel) and a Supabase backend. The former Windows desktop application was removed in version 0.2.0; it is referenced only in historical records (`CHANGELOG.md`, `releases/README.md`, `docs/FINAL_CODEBASE_AUDIT.md`, `docs/legacy/HYPERFRAMES_RESEARCH.md`).

This repository is **locally buildable and tested for the paths described below**, but it is **not production-release ready**. Live Supabase and Gemini verification, Android feature completion, app signing, and clean-machine installation remain unverified. See `docs/FINAL_CODEBASE_AUDIT.md` for evidence and `docs/SUPABASE_INTEGRATION_HANDOFF.md` for the remaining integration work.

## Current status

| Component | Folder | Status |
|---|---|---|
| Public website (React + TypeScript + Vite) | `Website/` | 14 tests pass; production build passes |
| Admin dashboard (protected `/admin`) | `Website/src/admin` | Server-authorized by Edge Functions + RLS; includes release (Android-only), announcements, users, models, audit logs; live authorization not yet tested |
| Android application (Kotlin + Gradle) | `Android Application/` | Debug and unsigned release APKs build; functional scaffold, not release-ready |
| Android artifacts | `Application/Android/` | `app-debug.apk`, `app-release-unsigned.apk`, `version.json`, `SHA256.txt` |
| Supabase client config (public URL + publishable key) | `Website/.env` | Configured for project `mldarhjhekcaunzabxvb` (ap-south-1); gitignored |
| Supabase schema, RLS, migrations | `supabase/migrations` | `001_initial.sql`, `002_stage_c_security_hardening.sql`, `20261105104123_remove_windows_platform_support.sql` (Android/Web-only platform constraints; matches live state; SQL not re-executed here) |
| Supabase Edge Functions | `supabase/functions` | All 11 bundle with esbuild (incl. Android-only `admin-releases`/`admin-announcements` and `admob-ssv-callback`); **not deployed** by this repository |
| AdMob rewarded ads (Android) | `Android Application/app/src/main/java/com/tornado/videoeditor/ads` | SDK + UMP consent integrated; debug=test IDs, release=production IDs; SSV backend implemented; **live AdMob/SSV not yet tested** (requires device + dashboard config) |
| Live Gemini text/TTS | `supabase/functions/gemini-request` | **Not verified**; no live credentials used |
| App signing (Android) | `Application/Android/` | Release APK unsigned; no keystore configured |
| Git history | repository root | **Unavailable**; `git` is not installed in this environment |

Status vocabulary: **PASS** means the command was executed here and succeeded. **NOT VERIFIED** means it was not executed. **BLOCKED** means a required external prerequisite is missing. Do not convert an unverified item into a pass without recording the actual result.

## What this project contains

```
Tornado-Video-Editor/
  README.md
  CHANGELOG.md
  LICENSES.md
  docs/
    FINAL_CODEBASE_AUDIT.md
    SUPABASE_INTEGRATION_HANDOFF.md
    SUPABASE_DATABASE_SPECIFICATION.md
    TESTING.md
    TROUBLESHOOTING.md
    DEVELOPMENT_GUIDE.md
    DEPLOYMENT.md
    SECURITY.md
    PROJECT_ARCHITECTURE.md
    legacy/HYPERFRAMES_RESEARCH.md   (historical, former Windows render path)
    design/DESIGN_SYSTEM.md
  Website/                 React site and admin UI (Android-only messaging)
  supabase/                Migrations, RLS, CLI config, Edge Functions, scripts
  Android Application/     Kotlin/Gradle app
  Application/Android/     Built APKs, version.json, SHA256.txt
  tools/                   Setup/validation/packaging notes and scripts
```

## Requirements

### Website

- Node.js 22+
- npm
- A Supabase project only if you want live auth, credits, admin data, or AI requests

### Android application

- JDK 17+ (Android Studio JBR 21 was used here)
- Android SDK platform 34 and build tools 34
- `ANDROID_HOME` or `ANDROID_SDK_ROOT` set, or `local.properties` with `sdk.dir=...`

### Supabase

- Project: `mldarhjhekcaunzabxvb` (region `ap-south-1`)
- Server secrets (service-role key, `API_ENCRYPTION_KEY`, optional `GEMINI_API_KEY`) are configured as Edge Function secrets — never in client files

## Quick start

```powershell
# Website
cd Website
cmd /c "npm ci"
cmd /c "npm run dev"          # or: npm run build

# Android
cd "..\Android Application"
.\gradlew.bat --no-daemon testDebugUnitTest assembleDebug assembleRelease
```

PowerShell may block `npm.ps1`. Use `cmd /c "npm ..."` or change your execution policy deliberately.

### Supabase configuration

This repository is configured for the **Tornado Video Editor** Supabase project:

- Project ref: `mldarhjhekcaunzabxvb`
- Region: `ap-south-1` (Mumbai)
- Public URL: `https://mldarhjhekcaunzabxvb.supabase.co`
- Publishable key: set in `Website/.env` (gitignored)

Only public values live in client `.env` files. Server-side secrets — `SUPABASE_SERVICE_ROLE_KEY`, `API_ENCRYPTION_KEY`, `GEMINI_API_KEY` — belong in Supabase Edge Function secrets, **never** in client files or this repository. Use `supabase/scripts/set-secrets.cmd` and `supabase/scripts/deploy-functions.cmd` once the service-role key and Gemini key are supplied. See `docs/SUPABASE_INTEGRATION_HANDOFF.md` for the full migration, admin bootstrap, deployment, and verification sequence.

Without the server secrets, the website runs in a clearly defined local mode: public pages and admin UI render, but live sign-in, credits, AI requests, and admin data remain unavailable and are never faked. Local project/editing features are not part of the website; they belong to the Android app roadmap.

## Build, test, and package

| Task | Command |
|---|---|
| Website tests | `cd Website && cmd /c "npm test"` |
| Website build | `cd Website && cmd /c "npm run build"` |
| Website type check | `cd Website && cmd /c "npm run lint"` |
| Android tests + APKs | `cd "Android Application"` then `gradlew.bat testDebugUnitTest assembleDebug assembleRelease` |
| Supabase Edge Function bundle check | `node tools/check-edge-functions.mjs` |
| Secret scan | `node tools/validation/scan-secrets.mjs .` |

## Local artifacts

### Android

```
Application/Android/app-debug.apk
  Size:      5,780,013 bytes
  SHA-256:   f60f27d644717d4416cebcc835320dc6c5a1df691939163835b0bfba65da4fe4
Application/Android/app-release-unsigned.apk
  Size:      4,722,886 bytes
  SHA-256:   295050e7e2d3e1edb15ae7f4688715ae39c0c3beddd1d1fbca907f12e7d29d4b
```

The release APK is **unsigned**. The Android app is a functional scaffold: it builds and launches, but real auth, credits, AI requests, native rendering, and rewarded ads are not yet implemented.

## Architecture summary

- **Website** — React 18 + TypeScript + Vite static build; public pages and a protected admin panel; Downloads page lists published Android releases only.
- **Android** — Kotlin native app (scaffold). Supabase auth, credits, Gemini, native rendering, and rewarded ads are future work.
- **Supabase** — Auth, PostgreSQL (RLS), Edge Functions for privileged operations (credits, admin, Gemini, API-key encryption). Platform constraints are Android/Web only.

See `docs/PROJECT_ARCHITECTURE.md` for details.

## Deployment readiness (verified 2026-11-28)

Read-only probes of the live project confirmed:

- Supabase Auth reachable; email/password enabled.
- Edge Functions `rewarded-ad`, `admin-users`, `gemini-request` are deployed and JWT-enforced.
- `admob-ssv-callback` is **not deployed** (HTTP 404) — deploy before live rewarded credits can work.
- Migration `20261106120000_add_rewarded_ad_attempts.sql` application status unverified.
- AdMob dashboard SSV callback URL registration is a manual step.

See `docs/DEPLOYMENT.md` for exact commands and the manual checklist.

## Known limitations

- **Live services are unverified.** No Supabase migration execution, Edge Function deployment, Gemini key, TTS call, or live auth/credit flow has been verified. The configured model IDs are an application contract, not proof from the provider.
- **Android is not feature-complete.** It is a buildable scaffold with no working Supabase/Gemini flow, credit integration, native renderer, or rewarded ads.
- **The Android release APK is unsigned.** Sign with a keystore kept outside the repository before distribution.
- **The website admin/Downloads live behavior is unverified** against the real project (needs deployment + secrets).
- **No Git history.** This environment has no `git` executable, so no commit/diff state can be attested.

## Documentation

- `docs/FINAL_CODEBASE_AUDIT.md` — verified results, evidence, defects fixed, remaining risks (includes historical Windows-era evidence)
- `docs/SUPABASE_INTEGRATION_HANDOFF.md` — manual setup and live verification sequence
- `docs/DEVELOPMENT_GUIDE.md` — local development setup
- `docs/TESTING.md` — what is tested and how
- `docs/TROUBLESHOOTING.md` — common environment and runtime failures
- `docs/SECURITY.md` — secret handling and security model
- `docs/PROJECT_ARCHITECTURE.md` — component boundaries
- `docs/DEPLOYMENT.md` — packaging and hosting notes
- `docs/legacy/HYPERFRAMES_RESEARCH.md` — historical research on the former Windows render path

## License

See `LICENSES.md` for third-party dependency licenses and attribution obligations.
