# Changelog

## [0.5.0] - 2026-12-02

Email/password-only authentication (Google OAuth removed from product scope).

### Added
- Website: `/sign-up` (email/password/re-enter, client-side validation, generic confirmation screen), rewired `/sign-in` (email/password), `/forgot-password` (generic response), `/auth/confirm` (token-hash email confirmation with deliberate Continue to avoid scanner consumption), `/auth/reset-password` (token-hash recovery verification → new password → sign-out → login). Recovery route is cross-device HTTPS (no app deep-link dependency).
- `Website/src/lib/authValidation.ts` (+ tests): shared email normalization (trim only), password policy parity (>=8), match check; never trims/case-folds passwords; confirmation field never sent to the API.
- Android: sign-up mode (email/password/re-enter), forgot-password flow (email → recover endpoint) added to the account panel; session storage moved to Android Keystore-backed AES-GCM encryption (`security/EncryptedPrefs.kt`) — plaintext SharedPreferences no longer used; passwords never stored.
- `supabase/config.toml`: local email/password-only mirror ([auth] enable_signup, anonymous disabled, minimum_password_length 8, confirmations; [auth.external.google] enabled=false) and `admob-ssv-callback` `verify_jwt=false` (public SSV callback) preserved with all other functions JWT-protected.

### Removed
- Google login UI from website (Navbar button, SignIn Google card, "Sign in with Google" brand/divider references) and any OAuth path in the Android app. Active docs updated (development guide, architecture, security, database spec, handoff, troubleshooting, website README/deploy guide, privacy, Android README). Historical audit records retained and labelled.

### Hosted settings — NOT APPLIED (requires Dashboard/Management API authorization)
- Email provider enabled, signup enabled, confirm email enabled, Google disabled, other social/phone/anonymous disabled, password minimum >=8. No Management API token available; exact Dashboard steps provided in `docs/SUPABASE_INTEGRATION_HANDOFF.md`.
- SMTP: not configured; built-in testing mailer is insufficient for public release; owner action required.
- Production website domain not established; redirect allowlist and recovery templates pending deployment + Dashboard config.

## [0.4.1] - 2026-11-30

Real moving-video compositing + real audio pipeline + preview controls (final master pass).

### Added
- `rendering/VideoFrameProvider.kt` — native video decoding via MediaExtractor + MediaCodec (rotation-aware; seek-forward decode; one frame in memory at a time). Video clips now render as actual moving video in exports (poster-frame-only limitation removed).
- `rendering/AudioMixer.kt` — decodes imported audio (file or video audio track) to PCM, resamples to 44.1 kHz, mixes multiple tracks with timeline placement, per-track volume, fade-in/out, and clipping-safe summing.
- `RenderPipeline` now consumes `videoLayers` (timeline-placed, just-in-time decoded) and `audioTracks` (real audio); generated tone removed. Silent compositions handled correctly (no audio track).
- `MainActivity` export path maps the validated editing plan → video layers + audio tracks; preview panel with play/pause/seek/duration on the exported MP4; persistent SAF read permissions (`takePersistableUriPermission`); async asset thumbnails (image decode / video first frame).
- `GeminiClient` prompt now preserves the current plan + recent chat so follow-up requests regenerate the FULL updated plan (context preservation).

### Verification
- Android unit tests + `assembleDebug`/`assembleRelease` must pass (run in this pass).
- On-device moving-video/audio synchronization verification remains a required physical-device step (not claimed).

## [0.4.0] - 2026-11-30

Android core editor implementation (project management, media import, Gemini chat editing, composition-from-plan, export).

### Added
- `model/Models.kt` — MediaAsset, ChatMessage, EditingPlan/PlanClip/PlanText/PlanAudio, Project, and `EditingPlanValidator` (rejects nonexistent assets, invalid timestamps, unsupported ops/animations, out-of-range values; no unsafe URLs/fs references).
- `project/ProjectStore.kt` — local JSON project storage (atomic saves; no media upload; safe create/open/rename/delete/restore).
- `media/MediaImporter.kt` — Storage Access Framework import (image/video/audio), metadata (name/type/size/duration/resolution), automatic sequential labels (Image 1, Video 1, Audio 1).
- `ai/GeminiClient.kt` + `EditingPlanParser` — asks the existing authenticated `gemini-request` Edge Function for an editing plan, parses and validates locally; model selection via Brain tiers (no raw model IDs); credits charged server-side.
- `rendering/HyperFramesComposition.buildForPlan(...)` — plan → HyperFrames-style composition with timed clip/text layers, fade/zoom/slide animations, deterministic `__seek` timeline.
- MainActivity rewritten as the production editor: project home/workspace, media panel, chat, plan summary, preview (MediaPlayer on exported file), export with progress + cancel + share/save-to-gallery, account/credits/ads, Gemini-key save.
- Unit tests: `ModelTests` (8), plus existing plan/composition tests.

### Status
- Build/tests must pass; on-device end-to-end (Test Cases A–E) is the remaining verification step (no physical device in this environment).

## [0.3.1] - 2026-11-28

HyperFrames-on-Android feasibility investigation + isolated rendering proof of concept.

### Findings
- HyperFrames CLI/engine/producer require Node ≥22, a Chromium executable via Puppeteer, and system FFmpeg; none are available natively on Android (hard blocker for unmodified use).
- The HyperFrames **composition model** (HTML/CSS + timeline seek) is portable; only the capture/encode half needs an Android adapter.

### Added
- `rendering/HyperFramesComposition.kt` — pure composition builder honoring the HF document contract (`data-composition-id/width/height/start/duration`, `data-track-index`, `window.__seek` timeline), with an in-app generated sample image asset.
- `rendering/RenderPipeline.kt` — local MP4 renderer: WebView (system Chromium) → per-frame Bitmap capture → MediaCodec H.264 (+ AAC tone audio) → MediaMuxer → MP4. No Node/Puppeteer/FFmpeg/network.
- `PoCRenderActivity.kt` + `activity_poc_render.xml` — isolated test screen; entry button added to `MainActivity`.
- `HyperFramesCompositionTest` — 5 unit tests (composition contract, escaping, clamping, sample asset).
- `docs/HYPERFRAMES_ANDROID_FEASIBILITY.md` — findings, approach comparison, device test instructions.

### Verification
- Android unit tests (previous 19 + 5 new) and `assembleDebug`/`assembleRelease` required to pass.
- On-device MP4 render **NOT yet executed** (no physical device in this environment); the activity reports the output path/size/resolution/duration/codec and manual verification steps are documented.

## [0.3.0] - 2026-11-28

Final completion, cleanup, security audit, and deployment-readiness pass.

### Changed
- Website copy corrected to present only shipped functionality (account, credits, optional rewarded ads) and clearly mark media import / AI editing / rendering / export as roadmap items. Home, Features, How-it-works, and Support pages updated; no unfinished feature is advertised as operational.
- Deployment documentation updated with verified live-project status (read-only probes): Auth reachable and email/password enabled; `rewarded-ad`, `admin-users`, `gemini-request` deployed; `admob-ssv-callback` **not deployed** (404); migration `20261106120000_add_rewarded_ad_attempts.sql` unverified; AdMob dashboard SSV URL registration required.

### Removed (verified dead/unused)
- `Android Application/app/src/main/java/com/tornado/videoeditor/Credits.kt` — unused stub object; all credit logic lives in `SupabaseApi`.
- `tools/check-edge-functions.cmd` — non-functional legacy batch tool; replaced by `tools/check-edge-functions.mjs` (sole referenced tool).

### Fixed
- Secret scanner false-positive handling for prose/identifiers; Windows-reference scanner allowed-list includes post-removal evidence docs.

### Verified
- Website: lint PASS, 14/14 tests PASS, production build PASS.
- Edge Functions: 11/11 bundle PASS; SSV offline tests 21/21 PASS.
- Secret scan PASS (no high-risk findings); Windows-reference scan PASS (no actionable refs).
- Android: `testDebugUnitTest assembleDebug assembleRelease` PASS; per-build-type AdMob IDs verified (test vs production); debug APK signature verified (v2); release APK unsigned.

## [0.2.2] - 2026-11-26

P0 fix: Android sign-in stuck + rewarded-ad inactive.

### Root cause
`SupabaseApi.requestJson` threw uncaught transport exceptions (timeout/DNS/TLS/IO) from the
worker thread. `MainActivity` never received a terminal result, so the UI stayed on
"Signing in…" forever and the session was never saved; REFRESH then showed the signed-out
UI and the rewarded-ad button stayed disabled.

### Fixed
- `SupabaseApi` now never throws: every public method returns `Result`; all IO/timeout/
  DNS/TLS exceptions are mapped to typed, user-facing errors (`ERR_NETWORK`, `ERR_TIMEOUT`,
  `ERR_INVALID_CREDENTIALS`, `ERR_EMAIL_NOT_CONFIRMED`, `ERR_EMAIL_NOT_REGISTERED`,
  `ERR_UNAUTHORIZED`, `ERR_SERVER`). Parsers extracted as pure functions.
- `MainActivity` rewritten with `lifecycleScope` + `Dispatchers.IO`: loading states are always
  cleared in all paths; signing-in button disabled during the request; errors are shown;
  signed-in session is preserved across REFRESH; expired session (401) clears only when
  confirmed and shows an explicit message; rewarded-ad tap gives clear feedback when signed
  out / at limit / pending; duplicate taps blocked via `adFlowBusy`.
- No client-side credit granting; SSV remains the only credit route.

### Verified
- Android unit tests include new `SupabaseApiParsingTest` (10 cases) + existing
  `RewardFlowMachineTest`; `testDebugUnitTest assembleDebug assembleRelease` pass.
- Debug/release AdMob IDs and Supabase URL+publishable key re-verified in built artifacts.

### Not verified
- Physical-device run not available in this environment (no ADB device). Diagnostics logging
  added; see `docs/TROUBLESHOOTING.md` for logcat steps.

## [0.2.1] - 2026-11-06

AdMob rewarded ads (Android) + Supabase server-side verification (SSV).

### Added
- Android: Google Mobile Ads SDK (`play-services-ads` 23.6.0) + User Messaging Platform 3.0.0 (consent), initialized once per process after consent resolution (`AdsInitializer`).
- Android: rewarded-ad UI states (loading/ready/showing/pending verification/verified/failed/unavailable/limit) via a pure state machine (`RewardFlowMachine`) and `RewardedAdManager`.
- Android: Supabase REST/Edge-Function client (`SupabaseApi`) — email/password sign-in, credit balance reads (RLS), reward status, attempt creation, attempt polling.
- Debug builds use Google test AdMob IDs; release builds use the production Tornado IDs (verified in packaged resources).
- Backend: migration `20261106120000_add_rewarded_ad_attempts.sql` — `rewarded_ad_attempts` table (one-time attempts, unique SSV transaction id) + atomic `apply_rewarded_ad_credit` RPC enforcing the 6/day and 60-credit/day caps inside the credit transaction.
- Backend: `rewarded-ad` Edge Function now creates authenticated one-time attempts and reports real status/limits.
- Backend: new `admob-ssv-callback` Edge Function — public callback verifying ECDSA P-256/SHA-256 signatures with Google's rotated public keys (cached ≤24h), field validation (ad unit, reward 10 credits, timestamp skew, transaction id), attempt checks, and atomic credit grant.
- `docs/ADMOB_REWARDED_ADS.md` with callback contract, dashboard requirements, and testing instructions.

### Verified
- Edge Functions: 11/11 bundle.
- SSV unit tests: 21/21 (`tools/validation/ssv-node-test.mjs`, real ECDSA crypto incl. DER→raw conversion, key rotation/TTL).
- Android unit tests: `RewardFlowMachineTest` 8/8 (client reward never grants credits; verified only after backend confirmation).
- Android `testDebugUnitTest assembleDebug assembleRelease`: BUILD SUCCESSFUL; debug/release packaged resources confirmed to contain test/production AdMob IDs respectively.

### Not verified / manual
- Live AdMob ad serving and SSV callbacks not tested (no device/emulator, requires AdMob dashboard SSV URL configuration + deployed functions).
- Supabase migration/function deployment still requires the operator (service-role key not supplied).
- Android release APK remains unsigned.

## [0.2.0] - 2026-11-06

Android + Website-only product. The Windows desktop application is removed completely.

### Removed
- `Windows Application/` (entire directory: Electron source, preload/renderer/main, components, libs, tests, scripts, resources, `node_modules`, `dist`, `release`, `hyperframes` leftovers).
- `Application/Windows/` (installer exe, previous-installer backup, `version.json`, `SHA256.txt`, README).
- Windows-only audit artifacts under `docs/audit/` (windows-build/test/package logs, UI/render smoke reports + MP4, smoke logs, `asar-list.txt`).
- Root `package.json` scripts `setup:windows`, `test:windows`, `build:windows`, `research:report`.
- `.env.example` `[Desktop]` section and Desktop annotations; `.gitignore` Electron block.
- `LICENSES.md` Windows-only dependency entries (Electron, electron-builder, HyperFrames, Puppeteer/Chromium, GSAP, FFmpeg).
- Website Windows messaging: home page hero/platform cards, features cross-platform card, Downloads Windows branch, release-notes Windows bullets, FAQ/Getting-started Windows instructions, admin releases Windows option, admin announcements Windows target option, SEO meta description.
- Supabase Windows platform values: `user_devices.platform`/`app_releases.platform`/`announcements.target_platform` unions removed from `supabase/database.types.ts` and the website copy.

### Added
- Migration `supabase/migrations/20261105104123_remove_windows_platform_support.sql` (Android/Web-only constraints; already applied to the live project — not re-applied).
- Patch-provided `admin-releases` and `admin-announcements` Edge Function sources (Android-only validation) plus per-function `_shared/utils.ts` copies, applied verbatim from the approved patch.
- `docs/legacy/HYPERFRAMES_RESEARCH.md` (moved from `docs/engineering/`; historical).

### Changed
- Website admin release management is Android-only; announcements target Android or All.
- `tools/sync-db-types.cmd` syncs only to `Website/src/lib`.
- Docs rewritten for the Android + Website architecture: README, architecture, testing, security, deployment, troubleshooting, development guide, Supabase handoff, database specification, design system, Android READMEs, Terms page.
- `CHANGELOG.md`/`releases` historical entries labelled as historical; the former Windows app is referenced only as history.

### Verified
- Edge Functions: 10/10 bundle with esbuild (including patched admin-releases/admin-announcements).
- Website: tests + build re-run after edits (see completion-pass-2026-11-06 evidence).
- Android: build/test verification (see completion-pass-2026-11-06 evidence).
- Secret scan and repository-wide Windows/Electron/installer scans clean (only labelled historical references remain).

## [0.1.1-integration] - 2026-11-04

Supabase-facing completion pass. Public project credentials (URL + publishable key) for the real Supabase project `mldarhjhekcaunzabxvb` (ap-south-1) are now configured in `Website/.env` and `Windows Application/.env`; server-side secrets remain OUT of the repository.

### Added
- `supabase/database.types.ts` (canonical) with accurate Supabase TypeScript types for all 12 tables and functions; synced copies in `Website/src/lib/database.types.ts` and `Windows Application/src/lib/database.types.ts` via `tools/sync-db-types.cmd`. Client factories now use `createClient<Database>`.
- New `admin-audit-logs` Edge Function (server-authorized, paginated, action filter) + `AdminAuditLogs` page wired into the admin nav and routes.
- Website Account page: live credit balance, recent credit transactions (RLS reads), and server-encrypted Gemini key save/remove/status via the `user-api-key` Edge Function.
- Website Sign In page: "Forgot your password?" flow using `resetPasswordForEmail`.
- Windows app: automatic device registration (`user_devices` upsert with stable per-install device ID, platform, app version) on sign-in/session restore; "Reset password" button on the account controls.
- `tools/check-edge-functions.mjs` (bundles all 10 functions), `tools/validation/scan-secrets.mjs` (repo secret scanner), `supabase/scripts/set-secrets.cmd`, `supabase/scripts/deploy-functions.cmd`, `supabase/scripts/bootstrap-admin.sql.template`, and `Android Application/Build Android.cmd`.
- `Website/.env.example` and `Windows Application/.env.example` templates (referenced by README but previously missing).

### Fixed
- Website Downloads page type-correctness: `checksum`/`minSupportedVersion` now accept DB `null`.
- Windows `App.test.tsx` no longer depends on the local `.env` state; it mocks the Supabase client to exercise the unconfigured fallback deterministically.

### Verified in this environment
- Website: 14 tests pass (6 files, incl. admin audit-log page); TypeScript + Vite production build passes.
- Windows: 23 tests pass (7 files, incl. new device-registration tests); renderer + main/preload build passes.
- Windows installer: rebuilt with dependency source maps excluded; 98,787,716 bytes, SHA-256 `009bba10c23361350efc6f3865b3cf4ae60b3f382f9f8bae5f060b9b2cc8e262` (unsigned).
- Android: `testDebugUnitTest assembleDebug assembleRelease` passes; APK hashes unchanged (debug `f60f27d64471…`, release-unsigned `295050e7e2d3…`).
- Supabase Edge Functions: all 10 bundle with esbuild (including `admin-audit-logs`).
- Secret scan: no high-risk secret values in the tree; only expected publishable key in gitignored `.env` files (reported as INFO).

### Not verified / blocked (unchanged)
- Live Supabase verification, Edge Function deployment, and Gemini/TTS calls remain BLOCKED until the user supplies the service-role key and Gemini key via secure environment configuration.
- Windows installer remains unsigned and not self-contained; Android remains a buildable scaffold without live auth/AI/rendering.

## [0.1.1-verification] - 2026-11-03

Build, test, package, and runtime verification pass on the existing 0.1.x codebase. No live cloud credentials were used.

### Fixed
- Packaged Electron renderer now loads with relative asset paths; the blank-window packaging failure was fixed.
- Added a shared renderer/preload/main API contract and runtime validation for every IPC payload.
- Hardened Electron IPC: trusted sender checks, sandbox/context isolation, no Node integration, navigation and new-window denial, default permission denial, save-dialog-approved output paths, composition size limits, process-tree cancellation, and ffprobe output verification.
- Added runtime discovery for Node.js 22+, FFmpeg/ffprobe, Chrome/Chromium, HyperFrames, and GSAP, including PATH, WinGet, common-install, bundled-resource, and environment overrides.
- Added generated-voiceover validation (base64, size, MIME, magic bytes, duration) and strict Gemini editing-plan parsing that drops unknown assets, clamps timings, and rejects invalid plans.
- Added packaged UI and render smoke modes with reproducible JSON reports and a synthetic-media render check.
- Packaging now preserves the previous installer and writes `version.json` plus `SHA256.txt`.
- Added optional `npm run prepare-runtime` for bundling Node/FFmpeg/ffprobe into `resources/runtime`.
- Website: `/admin` waits for server-side administrator verification; the sign-in gate no longer trusts a local-storage flag; the Downloads page renders only absolute HTTP(S) URLs; release-notes wording matches actual local-build behavior.
- Website: migration `002` re-enables RLS and recreates policies for `user_devices`, `announcement_receipts`, and `ai_usage_events`; admin release/announcement functions return sanitized errors.
- Android: removed the legacy manifest `package` attribute, conflicting repositories, and the redundant wrapper task; added `android.useAndroidX=true`; fixed adaptive icon resources and the JUnit assertion.
- Android: Gradle wrappers honor `JAVA_HOME`; the converter uses `..\Application\Android`, falls back from `ANDROID_HOME`, copies debug/release APKs, and generates metadata through `scripts\write-android-metadata.ps1`.
- Android: fixed the converter's batch parsing failure caused by unescaped `)` characters in `echo` text inside parenthesized blocks.

### Verified in this environment
- Website: 12 Vitest tests in 5 files pass; TypeScript + Vite production build passes (`dist/assets/index-CRcR5jD5.js`, 203.75 kB).
- Windows: 18 Vitest tests in 6 files pass; TypeScript, Vite renderer, and Electron main/preload build pass.
- Windows: electron-builder NSIS packaging passes; installer `0.1.0` is 100,821,700 bytes with SHA-256 `c17d073a5baa229ddced3be68ec6b73dcf21760a2611ff148aa068f18a94be74` (unsigned).
- Packaged UI smoke: 9/9 checks pass, including preload bridge, IPC responses, absent Node globals, and relative asset paths.
- Packaged render smoke: 8/8 checks pass; output is H.264/AAC 1920x1080, 30 fps, 3.000 s; MP4 SHA-256 `DD1F67B70AB7DE39241DC92CD8B5FC9D22F5142AE0872353F811D24B953F86C0`.
- Android: `testDebugUnitTest assembleDebug assembleRelease` passes; debug APK 5,780,013 bytes (SHA-256 prefix `f60f27d64471`), unsigned release APK 4,722,886 bytes (SHA-256 prefix `295050e7e2d3`); `Converter app.bat` completes all 9 steps.
- Supabase Edge Functions: all 9 bundle with esbuild 0.21.5 (exit 0).
- Secret hygiene: no populated `.env`, service-role key, or API key found in audited source or `app.asar`.

### Not verified / blocked
- No live Supabase project, PostgreSQL execution, RLS test, Edge Function deployment, Gemini text call, or TTS call.
- No Windows installer install/uninstall/upgrade on a clean machine; no code signing.
- The packaged Windows runtime is not self-contained (system Node/FFmpeg/Chrome required).
- Android has no instrumentation/device test, real auth/AI/render flow, or signed release.
- Git is unavailable in this environment, so no commit history exists.

## [0.1.1-stage-c] - 2026-10-29

### Fixed / hardened
- Added a forward Supabase migration for existing installations, signup profile/credit-account provisioning, explicit least-privilege table grants, corrected profile update policies, and atomic user-scoped idempotent credit mutations.
- Added server-authorized admin dashboard/user APIs and restricted encrypted user API-key rows to Edge Functions.
- Routed Gemini requests through server functions using request headers for API keys, validated editing plans and TTS audio payloads, and refunded failed requests where the compensating ledger entry can be confirmed.
- Disabled rewarded-ad credit grants until trusted provider-side verification is configured. Client claims cannot grant credits.
- Hardened Electron IPC sender validation, media import persistence, output-path approval, local rendering assets, and output validation with ffprobe.
- Corrected HyperFrames media timing markup, separated audio from visual clip tracking, and added composition adapter tests.
- Follow-up review corrected a remaining HyperFrames contract gap: video elements now carry `class="clip"`, and the composition root declares the computed `data-duration`; regression assertions were added.
- Aligned Brain Balanced with the requested high-thinking default where supported, made the backend honor the saved model setting for supported text models, and added an audited admin UI control for that setting. The forward migration corrects only the untouched version-1 seed row.
- Replaced the malformed Gradle wrapper JAR so the wrapper reaches the configured Gradle distribution download step.

### Verified in this environment
- 55 TypeScript/TSX implementation files parsed with zero syntax/transpile diagnostics in the follow-up check.
- 12 JSON files validated; two JavaScript files passed `node --check`.
- Dependency-free HyperFrames composition smoke checks passed, including media timing markup, local GSAP reference, caption escaping, and rejection of audio-only title-card output.
- FFmpeg and ffprobe executables are available.
- Follow-up source-only composition check passed for root duration, video clip timing/class, image clip markup, escaped captions, and local-only scripts.

### Not verified / blocked
- npm dependency installs failed because required package archives are not cached and registry access is unavailable; website/Windows type checks, tests, builds, and packaging remain unverified.
- Gradle wrapper starts but cannot download Gradle because `services.gradle.org` cannot resolve; no APK was built.
- No PostgreSQL server/client or live development Supabase project was available; migrations and Edge Functions were not executed against a database.
- No end-to-end Gemini call, Windows HyperFrames render, Windows installer, or provider-verified rewarded-ad flow was tested. Android rendering/authentication/credits remain scaffold-only.

## [0.1.0] - 2026-10-24

### Added
- Complete project root structure for Tornado Video Editor
- Public website (React + TypeScript + Vite) with public pages and protected admin panel
- Supabase schema, migrations, and Row Level Security policies
- Windows desktop application source (Electron + TypeScript + React) with HyperFrames render adapter
- Android application source (Kotlin + Gradle)
- Build, test, and packaging scripts (.bat) for website, Windows, and Android
- Documentation: architecture, development guide, security, testing, deployment, troubleshooting
- Engineering research: HyperFrames integration report
- Design system documentation
- .env.example templates with secret placeholders (no real secrets)

### Verified in this environment
- HyperFrames proof of concept: Node.js 22.16.0 + FFmpeg, composition rendered to valid MP4 (1920x1080, 10s, 30fps)
- FFmpeg installed and confirmed working

### Environment blockers (noted, not hidden)
- System Node.js 20.20.2 (HyperFrames requires >= 22); workspace-local Node 22 used for PoC
- No Docker, no Android SDK, no Windows code-signing certificate
- No AdMob account / app IDs available; rewarded-ad provider isolated but not activated
- No binaries (installer/APK) produced; build scripts are complete
