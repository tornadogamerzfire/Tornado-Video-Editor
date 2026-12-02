# Completion Pass Evidence — AdMob Rewarded Ads + SSV (2026-11-06)

## Backend

| Check | Result |
|---|---|
| Edge Function bundling (esbuild) | PASS — 11/11, incl. `admob-ssv-callback` (16.7 kB) and updated `rewarded-ad` (12.3 kB) |
| SSV signature/field/cache unit tests | PASS — 21/21 (`tools/validation/ssv-node-test.mjs`; real ECDSA P-256, DER→raw, 24h key cache) |
| Migration `20261106120000_add_rewarded_ad_attempts.sql` | Created (attempts table + `apply_rewarded_ad_credit` RPC); historical migrations untouched |
| `rewarded_ad_attempts` RLS | Read-own for authenticated; writes service-role only |
| Production ad-unit validation | `1303589672` / `ca-app-pub-2799689918348394/1303589672` |
| Daily caps | 6 ads/day, 60 credits/day (America/Los_Angeles), enforced inside atomic RPC |

## Android

| Check | Result |
|---|---|
| `testDebugUnitTest assembleDebug assembleRelease` | PASS — BUILD SUCCESSFUL (3m; 25 executed tasks) |
| Android unit tests (`RewardFlowMachineTest`) | 8 tests (client reward callback never grants credits; verified only after backend confirmation) |
| Debug packaged resources | Ads ID `ca-app-pub-3940256099942544~3347511713`; rewarded unit `.../5224354917` (Google test IDs) |
| Release packaged resources | Ads ID `ca-app-pub-2799689918348394~4395647716`; rewarded unit `.../1303589672` (production IDs) |
| Manifest | `APPLICATION_ID` meta-data present (resolved per build type) |
| SDK/consent | `play-services-ads` 23.6.0, UMP 3.0.0; single init after consent |
| Live ad load/show/SSV callback | NOT TESTED (no device/emulator; requires dashboard + deployed backend) |

## Files

- Android: `app/build.gradle`, `AndroidManifest.xml`, `TornadoApplication.kt`, `ads/AdsInitializer.kt`, `ads/RewardedAdManager.kt`, `ads/RewardFlowMachine.kt`, `net/SupabaseApi.kt`, `MainActivity.kt`, `activity_main.xml`, `strings.xml`, `proguard-rules.pro`, `test/.../RewardFlowMachineTest.kt`.
- Supabase: `migrations/20261106120000_add_rewarded_ad_attempts.sql`, `functions/_shared/ssv.ts`, `functions/rewarded-ad/index.ts`, `functions/admob-ssv-callback/index.ts`, `database.types.ts`, `scripts/deploy-functions.cmd`.
- Docs: `docs/ADMOB_REWARDED_ADS.md`, handoff/database spec/testing/deployment/dev guide updates.
