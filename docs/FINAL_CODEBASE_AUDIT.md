# Final Codebase Audit

> **Historical record.** This audit (2026-11-03/04) documents verification of the former
> multi-platform codebase, including the Windows desktop application. In version 0.2.0
> (2026-11-06) the Windows application was removed and the product became Android + Website + Supabase.
> See `README.md`, `docs/PROJECT_ARCHITECTURE.md`, and `docs/audit/completion-pass-2026-11-04.md`
> for the current state. The Windows verification evidence below is retained for history.

**Project:** Tornado Video Editor  
**Audit date:** 2026-11-03 (initial), 2026-11-04 (completion pass with Supabase client configuration)  
**Working copy:** `D:\Rupesh Pandey\Tornado-Video-Editor`  
**Audit type:** build, test, package, runtime smoke, security review, and handoff readiness

## 1. Executive summary

This revision is **locally buildable and demonstrably runnable** for the website and Windows desktop application, and the Android project compiles into debug and unsigned release APKs. The packaged Windows application was launched from the packaged `app.asar` payload, its preload/IPC bridge was exercised, and it rendered a real H.264/AAC MP4 through HyperFrames.

It is **not a production release**. Live Supabase, Gemini, and TTS behavior were not executed because no project credentials were supplied. The Windows installer is unsigned and depends on a system-installed Node.js 22+ and FFmpeg. Android remains a functional build scaffold, not a feature-complete editor. These are reported as **BLOCKED** or **NOT VERIFIED**, not as passes.

### Verdict by area

| Area | Verdict | Basis |
|---|---|---|
| Website source, tests, production build | **PASS** | 12 tests in 5 files; Vite production build completed (2026-11-04) |
| Website deployed/live behavior | **NOT VERIFIED** | No hosting or Supabase deployment performed |
| Windows TypeScript/Vite/Electron build | **PASS** | `npm run build` exit 0 (2026-11-04) |
| Windows unit tests | **PASS** | 23 tests in 7 files (incl. device registration) |
| Windows NSIS packaging | **PASS** | Installer produced and checksummed (2026-11-04) |
| Packaged Windows UI and security invariants | **PASS** | 9 UI smoke checks from packaged build |
| Packaged Windows HyperFrames render | **PASS** | Real 1920×1080, 30 fps, 3.000 s H.264/AAC MP4 |
| Client Supabase configuration | **PASS** | Public URL + publishable key set in `Website/.env` and `Windows Application/.env`; both apps type-check with generated DB types |
| Windows installer installation/upgrade flow | **NOT VERIFIED** | Installer was built but not installed on a clean machine |
| Self-contained Windows runtime | **NOT VERIFIED** | Smoke used system Node.js, WinGet FFmpeg, and system Chrome |
| Windows code signing | **BLOCKED** | No signing certificate; installer and app are `NotSigned` |
| Android debug/release build | **PASS** | `testDebugUnitTest assembleDebug assembleRelease` succeeded (2026-11-04) |
| Android signed release / feature parity | **BLOCKED / NOT VERIFIED** | Release APK unsigned; app remains a scaffold |
| Supabase SQL migrations and RLS execution | **NOT VERIFIED** | Project exists (`mldarhjhekcaunzabxvb`); migration not yet executed |
| Supabase Edge Functions bundling | **PASS** | All 10 functions bundle with esbuild (2026-11-04) |
| Supabase Edge Functions live execution | **NOT VERIFIED** | Not deployed; service-role/Gemini secrets not yet provided |
| Gemini text/TTS live calls | **NOT VERIFIED** | No live API key used |
| Secret hygiene in audited source | **PASS** | `tools/validation/scan-secrets.mjs` reports no high-risk values; only the expected publishable key in gitignored `.env` files |
| Git history / commit state | **BLOCKED** | `git` is unavailable in this environment |

## 2. Environment used

| Item | Value |
|---|---|
| OS | Windows 10.0.26200 (Windows 11 family), x64 |
| Node.js | `v24.14.0` |
| npm | 11.9.0 (invoked through `cmd /c` because PowerShell execution policy blocks `npm.ps1`) |
| Electron | 29.4.6 |
| HyperFrames | 0.8.191 (pinned) |
| Java | OpenJDK 21.0.7 (Android Studio JBR) |
| Android SDK | `C:\Users\GP ARWAL\AppData\Local\Android\Sdk` |
| FFmpeg / ffprobe | Gyan FFmpeg 9.0.2 full build (WinGet package path) |
| Chrome | `C:\Program Files\Google\Chrome\Application\chrome.exe` |
| Supabase / Gemini credentials | None supplied; none invented |

## 3. Verification evidence

### 3.1 Website

| Check | Result | Evidence |
|---|---|---|
| Unit/component tests | **PASS** | `docs/audit/website-test.log`: 12 tests, 5 files |
| TypeScript + Vite production build | **PASS** | `docs/audit/website-build.log` |
| Bundle output | Informational | `Website/dist/assets/index-B0IbO73a.js` (203.73 kB) |
| Admin authorization loading state | **PASS (unit)** | `AdminLayout.test.tsx` verifies no admin UI before server verification resolves |
| Navbar sign-in configuration gate | **PASS (unit)** | `Navbar.test.tsx` |
| Download URL scheme hardening | **PASS (unit)** | New `Downloads.test.tsx` rejects `javascript:`, `data:`, `file:`, protocol-relative, relative, empty, and non-string values |
| Live auth/RLS/download query | **NOT VERIFIED** | Requires a configured Supabase project |

The website tests emit React Router v6 future-flag warnings. They are non-fatal and do not affect the exit status.

### 3.2 Windows desktop application

| Check | Result | Evidence |
|---|---|---|
| TypeScript, Vite renderer, Electron main/preload build | **PASS** | `docs/audit/windows-build.log` |
| Unit tests | **PASS** | `docs/audit/windows-test.log` / completion-pass evidence: 23 tests, 7 files |
| NSIS packaging | **PASS** | `docs/audit/windows-package.log` |
| Previous installer preserved | **PASS** | `Application/Windows/Tornado Video Editor Setup 0.1.0.previous.exe` |
| Packaged UI smoke | **PASS** | `docs/audit/windows-ui-smoke.json`, 9/9 checks |
| Packaged render smoke | **PASS** | `docs/audit/windows-render-smoke.json`, 8/8 render checks |
| Render artifact probe | **PASS** | `docs/audit/windows-render-smoke.mp4` |
| Installer launch/install on clean machine | **NOT VERIFIED** | Not installed |

**Final installer (rebuilt 2026-11-04)**

```
File:      Application/Windows/Tornado Video Editor Setup 0.1.0.exe
Size:      98,787,716 bytes
SHA-256:   009bba10c23361350efc6f3865b3cf4ae60b3f382f9f8bae5f060b9b2cc8e262
Signed:    No (Get-AuthenticodeSignature = NotSigned)
Built at:  2026-11-04T09:31:25.889Z (Application/Windows/version.json)
```

The previous installer is preserved as `Tornado Video Editor Setup 0.1.0.previous.exe`. The packaged `app.asar` excludes dependency source maps (5,696 → 4,947 entries; 0 `.env`/`.map` files).

`Application/Windows/SHA256.txt` is generated by `scripts/package.js` and contains the same hash.

**Packaged UI smoke checks (all PASS)**

- document title is `Tornado Video Editor`
- renderer mounted (`#root children: 1`)
- workspace heading visible
- export panel visible
- preload bridge present
- IPC `getVersion` returns `0.1.0`
- IPC `projectList` returns an array
- `window.require` and `window.process` are not exposed
- renderer script sources are relative (`./assets/index-4MYaXHq4.js`)

**Packaged render smoke checks (all PASS)**

- runtime discovery found Node.js, FFmpeg, ffprobe, HyperFrames CLI, GSAP, and Chrome
- IPC render completed
- output file exists (164,528 bytes)
- video stream: H.264, 1920×1080
- audio stream: AAC, 48 kHz, 2 channels
- frame rate: `30/1`
- duration: `3.000000` s
- MP4 SHA-256: `DD1F67B70AB7DE39241DC92CD8B5FC9D22F5142AE0872353F811D24B953F86C0`

**Runtime paths actually used by the packaged smoke**

```
Node.js:    C:\Program Files\nodejs\node.exe (PATH)
FFmpeg:     C:\Users\GP ARWAL\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0.2-full_build\bin\ffmpeg.exe (PATH)
ffprobe:    ...\ffmpeg-9.0.2-full_build\bin\ffprobe.exe (PATH)
Chrome:     C:\Program Files\Google\Chrome\Application\chrome.exe (common install location)
```

This proves the application-level render path. It does **not** prove a self-contained distribution: the installer ships only a `resources/runtime/README.md`, not the binaries.

### 3.3 Package contents and Electron security

The packaged `app.asar` was listed to `docs/audit/asar-list.txt` (5,696 entries).

| Check | Result |
|---|---|
| Main, preload, renderer, shared API compiled files present | **PASS** |
| Renderer asset paths relative (`./assets/...`) | **PASS** |
| HyperFrames CLI and GSAP available unpacked | **PASS** |
| No `.env` files inside `app.asar` | **PASS** |
| No application `dist/**/*.map` files inside `app.asar` | **PASS** |
| `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` | **PASS (source review + smoke)** |
| Node globals absent from renderer | **PASS (smoke)** |
| IPC sender validated against the trusted renderer URL | **PASS (source review)** |
| Navigation and new-window requests denied | **PASS (source review)** |
| Permissions, device permissions, and permission checks denied by default | **PASS (source review)** |
| Output path must come from the save dialog and be absolute with the expected extension | **PASS (source review)** |
| Generated audio base64/MIME/size/magic bytes validated, then ffprobe-verified | **PASS (source review)** |
| Render output ffprobe-verified before reporting success | **PASS (smoke)** |

Dependency source maps and dependency test/data files are present inside the asar because the whole production dependency tree is packaged. No secret-bearing file was found. The website build does emit a public source map (`Website/dist/assets/index-B0IbO73a.js.map`); that is a deployment choice, not a secret leak.

### 3.4 Android

| Check | Result | Evidence |
|---|---|---|
| Gradle unit tests | **PASS** | `docs/audit/android-build.log` |
| `assembleDebug` | **PASS** | `app-debug.apk` |
| `assembleRelease` | **PASS** | `app-release-unsigned.apk` |
| Packaging script (`Converter app.bat`) | **PASS** | `docs/audit/android-converter.log` |
| Signed release APK | **BLOCKED** | No keystore configured |
| Auth, credits, Gemini, rendering on Android | **NOT VERIFIED / NOT IMPLEMENTED** | Scaffold only |

**Artifacts**

```
Application/Android/app-debug.apk
  Size:      5,780,013 bytes
  SHA-256:   f60f27d644717d4416cebcc835320dc6c5a1df691939163835b0bfba65da4fe4

Application/Android/app-release-unsigned.apk
  Size:      4,722,886 bytes
  SHA-256:   295050e7e2d3e1edb15ae7f4688715ae39c0c3beddd1d1fbca907f12e7d29d4b
```

The Android app declares `com.tornado.videoeditor`, version `0.1.0`, `versionCode 1`, `minSdk 24`, `targetSdk 34`, `compileSdk 34`. It does not yet implement working Supabase/Gemini flows, credit accounting, or a media renderer. Do not describe it as feature parity with Windows.

### 3.5 Supabase functions and SQL

| Check | Result | Evidence |
|---|---|---|
| Edge Function bundling/syntax with esbuild | **PASS** | `tools/check-edge-functions.mjs`, 10/10 exit 0 (incl. `admin-audit-logs`) |
| Generated bundles | Informational | `docs/audit/edge-bundle-check/*.js` |
| Migration SQL reviewed | **PASS (static review)** | `001_initial.sql`, `002_stage_c_security_hardening.sql` |
| Migration execution against PostgreSQL | **NOT VERIFIED** | No server/client available |
| RLS behavior with real JWTs | **NOT VERIFIED** | Requires a live project |
| Edge Functions deployed | **NOT VERIFIED** | Not deployed |
| Gemini/TTS live behavior | **NOT VERIFIED** | No API key supplied |

All ten functions bundle: `admin-announcements`, `admin-audit-logs`, `admin-dashboard`, `admin-models`, `admin-releases`, `admin-users`, `credit-transaction`, `gemini-request`, `rewarded-ad`, and `user-api-key`, plus the shared utility module.

## 4. Corrections made during this completion pass

### Website

- `src/admin/AdminLayout.tsx`: performs the server-side administrator verification through `fetchAdminStats()` and renders an explicit loading state instead of admin content before authorization resolves.
- `src/App.tsx`: documents that `AdminGate` is an authentication gate only; server authorization remains in `AdminLayout`, Edge Functions, and RLS.
- `src/components/Navbar.tsx`: Google sign-in uses the real Supabase `configured` state instead of a nonexistent local-storage flag.
- `src/pages/SignIn.tsx`: avoids flashing the “not configured” banner while auth state is still loading.
- `src/pages/Downloads.tsx`: only renders absolute `http:`/`https:` download URLs; all other schemes degrade to a disabled button.
- `src/tests/Downloads.test.tsx`: added regression tests for the URL sanitizer.
- `src/pages/ReleaseNotes.tsx`: replaced the stale “no binaries are included” text with accurate local-build and unpublished-artifact wording.
- `supabase/migrations/002_stage_c_security_hardening.sql`: re-enables RLS and recreates policies for `user_devices`, `announcement_receipts`, and `ai_usage_events`, preventing a hardening migration from accidentally widening access.
- `supabase/functions/admin-releases/index.ts`, `admin-announcements/index.ts`: return sanitized errors instead of raw database/auth messages.

### Windows application

- Packaged renderer now loads with relative asset paths; the packaged blank-window failure was fixed.
- Added a shared renderer/preload/main API contract and runtime validation for every IPC payload.
- Added runtime discovery for standalone Node.js 22+, FFmpeg, ffprobe, Chrome/Chromium, HyperFrames, and GSAP, including bundled-resource, PATH, WinGet, and common-install candidates with explicit override variables.
- Hardened Electron: trusted IPC sender checks, sandbox/context isolation, no Node integration, navigation denial, default permission denial, approved output paths, composition size limit, checked media paths, render cancellation with process-tree termination, and ffprobe output verification.
- Added generated-voiceover persistence with base64, size, MIME, magic-byte, and duration validation.
- Added strict Gemini editing-plan parsing: unknown asset labels dropped, timings clamped, invalid plans rejected rather than rendering an empty timeline.
- Added runtime diagnostics, render cancellation, and status-surface UX in the renderer.
- Added explicit UI and render smoke modes plus a reproducible synthetic-media render check.
- Packaging preserves the previous installer and now writes `version.json`, `SHA256.txt`, and checksum metadata.
- Added optional `npm run prepare-runtime` for bundling Node/FFmpeg/ffprobe into `resources/runtime`.

### Android

- Removed the legacy `package` manifest attribute rejected by modern Android Gradle Plugin.
- Removed conflicting project-level repositories and the redundant `wrapper` task.
- Added `gradle.properties` with `android.useAndroidX=true`.
- Added the JUnit dependency and corrected the sanity test to use `assertEquals`.
- Replaced invalid adaptive icons with `mipmap-anydpi` fallbacks and `mipmap-anydpi-v26` adaptive icons.
- Fixed the converter output path to `..\Application\Android`.
- Added `ANDROID_HOME` fallback when `ANDROID_SDK_ROOT` is absent.
- `Converter app.bat` now copies the release APK and generates `version.json` and `SHA256.txt` with a release-unsigned marker.

## 5. Remaining blockers and risks

### Blocking production release

1. **No live Supabase verification.** The Supabase project `mldarhjhekcaunzabxvb` exists and its public client configuration is in place, but migrations, RLS policies, triggers, credit RPC, Edge Functions, and admin authorization have not run against PostgreSQL because the service-role key was not supplied. Use `supabase/scripts/set-secrets.cmd`, `supabase/scripts/deploy-functions.cmd`, and `docs/SUPABASE_INTEGRATION_HANDOFF.md`.
2. **No live Gemini/TTS verification.** The configured model IDs (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`) and the `/v1beta/interactions` TTS shape must be validated against the provider account that will be used. Do not assume they exist or are enabled.
3. **Unsigned Windows artifacts and Android release.** SmartScreen will warn on the Windows installer. The Android release APK cannot be distributed as a release build until a keystore is configured.
4. **Installer not installed on a clean machine.** The payload was smoke-tested from `release/win-unpacked`; the NSIS install, uninstall, upgrade, shortcut, and per-user paths were not exercised.
5. **Packaged runtime is not self-contained.** The current installer requires system Node.js 22+, FFmpeg/ffprobe, and Chrome/Chromium. `prepare-runtime` exists but was not used for this installer.
6. **Android is a scaffold.** It builds, but it is not a working AI editor.

### Important non-blocking risks

- HyperFrames is pinned to `0.8.191`; its CLI contract can change across versions. Re-run the packaged render smoke after upgrades.
- `src/lib/rendering/hyperframesAdapter.ts` supports sequential visual clips, basic captions, audio tracks, and simple GSAP scaling. Preview is not a live timeline player; transitions, multi-track compositing, and professional NLE features are absent.
- The admin API CUIs use wildcard CORS and generic error responses. Authentication is Bearer-token based and no cookies are used, but production deployments should restrict allowed origins and add rate limiting.
- `API_ENCRYPTION_KEY` rotation is not automated. Rotating it makes existing stored user API keys undecryptable unless a re-encryption migration is performed first.
- The website production build includes a JavaScript source map. Remove it from public hosting if source exposure is not desired.
- The dependency tree is packaged in full, producing a roughly 100 MB installer. Tree-shaking/package pruning is a future optimization.
- `Build Diagnostics.bat` checks `ffmpeg` on `PATH`; the application itself can still find WinGet FFmpeg through runtime discovery. Treat the batch output as a quick hint, not the full runtime report.
- Git is not installed in this environment, so there is no commit, branch, or diff history to attest to.

## 6. Evidence index

| File | Contents |
|---|---|
| `docs/audit/website-test.log` | Website test run, 12 passed |
| `docs/audit/website-build.log` | Website production build |
| `docs/audit/windows-test.log` | Windows test run, 18 passed |
| `docs/audit/windows-build.log` | TypeScript/Vite/Electron build |
| `docs/audit/windows-package.log` | electron-builder/NSIS packaging |
| `docs/audit/windows-ui-smoke.json` | Packaged UI smoke report |
| `docs/audit/windows-render-smoke.json` | Packaged render smoke report |
| `docs/audit/windows-render-smoke.mp4` | Real rendered MP4 |
| `docs/audit/asar-list.txt` | Packaged `app.asar` file listing |
| `docs/audit/edge-bundle-check.log` | 9 Edge Function bundle results |
| `docs/audit/edge-bundle-check/` | Generated function bundles |
| `docs/audit/android-build.log` | Gradle build log |
| `docs/audit/android-converter.log` | Android packaging script log |
| `Application/Windows/version.json` | Installer version/build metadata |
| `Application/Windows/SHA256.txt` | Installer checksum |
| `Application/Android/version.json` | APK version/build metadata |
| `Application/Android/SHA256.txt` | APK checksums |

## 7. Reproduction commands

Run from the workspace root unless noted. On this machine, use `cmd /c "npm ..."` because PowerShell blocks `npm.ps1`.

```powershell
# Website
cd Website
cmd /c "npm test"
cmd /c "npm run build"

# Windows
cd "..\Windows Application"
cmd /c "npm test"
cmd /c "npm run build"
cmd /c "node scripts/package.js"

# Packaged UI smoke (quote the path because the workspace contains spaces)
$exe = (Resolve-Path "release\win-unpacked\Tornado Video Editor.exe").Path
$report = (Resolve-Path "..\docs\audit").Path + "\windows-ui-smoke.json"
Start-Process -FilePath $exe -ArgumentList @("--smoke-test=`"$report`"") -Wait -NoNewWindow

# Packaged render smoke
$report = (Resolve-Path "..\docs\audit").Path + "\windows-render-smoke.json"
Start-Process -FilePath $exe -ArgumentList @("--render-smoke-test=`"$report`"") -Wait -NoNewWindow

# Android (from Android Application)
$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME='C:\Users\GP ARWAL\AppData\Local\Android\Sdk'
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
.\gradlew.bat --no-daemon testDebugUnitTest assembleDebug assembleRelease

# Edge Function bundle check (from workspace root)
Website\node_modules\.bin\esbuild.cmd ..\supabase\functions\<name>\index.ts `
  --bundle --format=esm --platform=neutral "--external:https://*" `
  --outfile=docs\audit\edge-bundle-check\<name>.js
```

## 8. Handoff conclusion

The codebase now has a verified local path from source to a working Windows render and a reproducible set of build/test/package commands. The remaining work is environment-dependent integration, not speculative feature work: connect a development Supabase project, apply exactly one migration path, deploy the functions, verify auth/RLS/credits/Gemini with real credentials, then sign and install the Windows build. Follow `docs/SUPABASE_INTEGRATION_HANDOFF.md` for that sequence.

No statement in this audit should be read as proof that live Supabase, Gemini, TTS, Android feature parity, code signing, or a clean-machine installer flow works.
