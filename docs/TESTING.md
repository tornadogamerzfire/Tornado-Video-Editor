# Testing

Status vocabulary: **PASS** = executed in this workspace and succeeded. **FAIL** = executed and failed. **NOT VERIFIED** = not executed. **BLOCKED** = a required external prerequisite is missing. Do not turn an unverified claim into a pass.

## Current results

| Area | Result | Evidence |
|---|---|---|
| Website unit/component tests | **PASS** — 14 tests, 6 files | `docs/audit/website-test.log` |
| Website production build | **PASS** | `docs/audit/website-build.log` |
| Android Gradle unit test + debug/release build | **PASS** | `docs/audit/android-build.log` |
| Android converter packaging | **PASS** — 9/9 steps | `docs/audit/android-converter.log` |
| Supabase Edge Function bundling | **PASS** — 11/11 (incl. `admin-audit-logs`, `admob-ssv-callback`) | `tools/check-edge-functions.mjs` |
| Client Supabase configuration | **PASS** — public URL + publishable key set in `Website/.env`; website type-checks against generated DB types | `supabase/database.types.ts` |
| Android/Web platform schema | **PASS** — migration `20261105104123_remove_windows_platform_support.sql` present; types contain no `windows` union | `supabase/migrations/`, `supabase/database.types.ts` |
| Live Supabase / RLS / Edge Functions | **NOT VERIFIED** | Project exists; server secrets not yet provided |
| Live Gemini text / TTS | **NOT VERIFIED** | No provider key |
| Android device/instrumentation | **NOT VERIFIED** | No emulator/device run |
| Code signing | **BLOCKED** | No certificate or keystore |

## Website

```powershell
cd Website
cmd /c "npm test"     # 14 tests, 6 files
cmd /c "npm run lint" # TypeScript check
cmd /c "npm run build"
```

Tests live in `Website/src/tests/` and cover routing/shell rendering, admin authorization loading behavior, admin audit-log rendering, sign-in configuration, credit rules, and download-URL sanitization. React Router future-flag warnings are non-fatal.

Not covered: live Supabase auth, RLS, release queries, browser E2E, accessibility audits against a deployed site.

## Android application

```powershell
cd "Android Application"
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = 'C:\Users\<you>\AppData\Local\Android\Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

.\gradlew.bat testDebugUnitTest assembleDebug assembleRelease
.\Converter app.bat
```

`Converter app.bat` runs `gradlew test` and `assembleRelease`, copies the APK(s) to `..\Application\Android`, and regenerates `version.json` plus `SHA256.txt` through `scripts\write-android-metadata.ps1`.

The only unit test is a JUnit sanity test. No instrumentation test, emulator launch, on-device auth/credit/render flow, or signed release was tested.

## Supabase functions

Bundle each function with esbuild to catch syntax/import errors without deploying:

```powershell
cd "Website"
node_modules\.bin\esbuild.cmd supabase\functions\gemini-request\index.ts `
  --bundle --format=esm --platform=neutral "--external:https://*" `
  --outfile=..\docs\audit\edge-bundle-check\gemini-request.js
```

All eleven functions bundle successfully (run `node ../tools/check-edge-functions.mjs` from the repo root). Bundling does **not** prove RLS, SQL, JWT handling, provider access, or deployed behavior. Follow `docs/SUPABASE_INTEGRATION_HANDOFF.md` for live verification.

## AdMob SSV verification (offline)

Run `node tools/validation/ssv-node-test.mjs` from the repo root. It compiles `supabase/functions/_shared/ssv.ts` to CommonJS and exercises real ECDSA P-256 verification: valid signature, tampered message, malformed base64, missing signature, unknown `key_id`, field validation (ad unit, reward amount/item, timestamp skew, transaction id, custom data), and the 24-hour key cache. 21 checks total.

## Rules

- Never invent successful test results.
- Never replace a real integration test with a mock while claiming the live service was verified.
- Record actual pass/fail results in `CHANGELOG.md` or a run log.
- External-credential tests are gated behind configuration and report as skipped when unconfigured.
