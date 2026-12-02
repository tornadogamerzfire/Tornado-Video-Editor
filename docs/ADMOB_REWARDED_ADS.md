# AdMob Rewarded Ads + Server-Side Verification (SSV)

This document describes the rewarded-ad system in the Tornado Video Editor Android app and the Supabase backend verification flow.

## 1. Configuration summary

| Item | Debug (test) | Release (production) |
|---|---|---|
| AdMob App ID | `ca-app-pub-3940256099942544~3347511713` | `ca-app-pub-2799689918348394~4395647716` |
| Rewarded Ad Unit ID | `ca-app-pub-3940256099942544/5224354917` | `ca-app-pub-2799689918348394/1303589672` |

IDs are injected per build type in `Android Application/app/build.gradle` via `resValue`:

- `debug` → Google test IDs.
- `release` → production Tornado AdMob IDs.

Debug builds must never show production ads; production builds must never ship Google's sample IDs.

## 2. Reward policy (preserved, server-authoritative)

| Policy | Value |
|---|---|
| Credits per verified ad | 10 |
| Max rewarded ads per quota day | 6 |
| Max ad-earned credits per quota day | 60 |
| Quota reset timezone | America/Los_Angeles |

The Android client **never** grants credits. The reward UI moves to *pending verification*; the Supabase backend grants credits only after verifying the AdMob SSV callback.

## 3. SDK integration

- Dependency: `com.google.android.gms:play-services-ads:23.6.0` (pinned for compileSdk 34 / Kotlin 1.9.24 compatibility; upgrading requires Kotlin 2.1+ and compileSdk 35).
- Consent (GDPR/EU, US states): `com.google.android.ump:user-messaging-platform:2.2.0`.
- `AndroidManifest.xml` carries `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="@string/admob_app_id"/>`; the string is resolved per build type.
- `TornadoApplication` resolves consent once via UMP, then calls `MobileAds.initialize` exactly once per process.
- `RewardedAdManager` loads one cached rewarded ad at a time, sets `ServerSideVerificationOptions` custom data (from the backend attempt), shows it with lifecycle-safe callbacks, and reports state to the UI.

### File map

- `app/src/main/java/com/tornado/videoeditor/TornadoApplication.kt` — consent + SDK init.
- `app/src/main/java/com/tornado/videoeditor/ads/RewardedAdManager.kt` — load/show/state.
- `app/src/main/java/com/tornado/videoeditor/ads/RewardFlowMachine.kt` — pure UI state machine.
- `app/src/main/java/com/tornado/videoeditor/net/SupabaseApi.kt` — Supabase REST + Edge Function calls.
- `app/src/main/java/com/tornado/videoeditor/MainActivity.kt` — account + rewarded-ad UI.
- `app/src/main/res/layout/activity_main.xml` — UI.

## 4. Flow

1. User signs in (Supabase Auth, email/password).
2. User taps **Watch rewarded ad**.
3. Android calls `POST /functions/v1/rewarded-ad` (authenticated) → backend creates a one-time attempt (`rewarded_ad_attempts`, 30-minute expiry, random UUID `attempt_key`) and enforces daily limits *before* an ad is shown.
4. Android loads the rewarded ad with `custom_data = attempt_key`.
5. User watches the ad. AdMob sends a signed SSV callback to the configured backend endpoint.
6. Backend verifies: signature (ECDSA P-256/SHA-256, Google public keys), ad unit, reward amount 10, reward item `credits`, timestamp skew, attempt existence/expiry/pending, duplicate `transaction_id`, then daily limits — all before granting.
7. Backend grants 10 credits via the atomic `apply_rewarded_ad_credit` RPC (which enforces caps inside the DB transaction and is idempotent).
8. Android polls attempt status and refreshes the authoritative balance after `verified`.

If the ad is closed before the reward event, or the callback fails, no credits are granted and the UI shows the appropriate state.

## 5. SSV callback endpoint

- **Method/URL:** `GET https://<project-ref>.supabase.co/functions/v1/admob-ssv-callback` (public; no user JWT).
- AdMob console configuration: enable **rewarded server-side verification** on the production rewarded ad unit and set the callback URL above. This is a **manual dashboard action** — it cannot be configured from the repository.
- **Required query parameters** (all are validated): `ad_network`, `ad_unit`, `custom_data`, `reward_amount`, `reward_item`, `timestamp`, `transaction_id`, `signature`, `key_id`.
- **Custom data:** the server-generated attempt UUID (≤128 chars, opaque).
- **Public keys:** fetched from `https://gstatic.com/admob/reward/verifier-keys.json`, cached ≤ 24h, rotation-aware (`key_id` lookup; cache refreshes after 24h; stale cache kept only if refresh fails).
- **Message signed by Google:** the raw callback query minus `signature` and `key_id` (byte-exact as received — not decoded or re-sorted).
- **Signature:** ECDSA P-256, SHA-256, DER-encoded; converted to raw r||s for WebCrypto verification.
- **Replay/idempotency:** unique `ssv_transaction_id` per attempt; the credit grant uses idempotency key `admob-ssv:<transaction_id>`; duplicate callbacks return 200 without a second grant.
- **Response to Google:** 200 on success and on deterministic rejections (to stop retries); 400 for malformed/invalid callbacks; 500 for transient failures (Google retries up to 5×).

## 6. Database

New migration `supabase/migrations/20261106120000_add_rewarded_ad_attempts.sql`:

- Table `public.rewarded_ad_attempts` — one-time attempts, RLS read-own for authenticated users, service-role writes.
- Unique `(user_id, attempt_key)`; unique `ssv_transaction_id` (partial) for replay prevention.
- `public.apply_rewarded_ad_credit(...)` — SECURITY DEFINER RPC that enforces daily caps inside the same transaction as the atomic credit grant (serialized per user via the credit-account row lock).

No historical migrations were modified.

## 7. Supabase secrets / deployment

- No new secrets are required for SSV (Google public keys are fetched at runtime).
- Deploy the Edge Functions: `supabase/scripts/deploy-functions.cmd mldarhjhekcaunzabxvb` (includes `admob-ssv-callback`, `rewarded-ad`).
- Apply the new migration (live project requires a manual SQL apply or `supabase db push`).
- Existing secrets (`SUPABASE_SERVICE_ROLE_KEY`, `API_ENCRYPTION_KEY`, `GEMINI_API_KEY`) are unchanged and still server-only.

## 8. Testing

- **Unit (offline):** `node tools/validation/ssv-node-test.mjs` — 21 checks: signature verification (valid/tampered/bad-base64/missing/unknown key), field validation, DER→raw conversion, key caching/TTL.
- **Android unit:** `RewardFlowMachineTest` — 8 tests covering states and the invariant that client callbacks never transition to VERIFIED.
- **Build:** `gradlew.bat testDebugUnitTest assembleDebug assembleRelease` must pass (test IDs in debug, production IDs in release).
- **Live AdMob:** `NOT TESTED` — requires a device/emulator with Google Play services, a configured AdMob account, the SSV callback registered in the AdMob console, and deployed backend functions. Google's SSV testing tool (AdMob UI) can generate a test callback against a deployed endpoint.

## 8.5 Verified live deployment status (2026-11-28)

A read-only probe of the live project confirmed:

- Supabase Auth reachable; email/password enabled.
- `rewarded-ad` Edge Function deployed (JWT enforced).
- `admob-ssv-callback` **not deployed** (HTTP 404) — deploy before live SSV credits can work.
- Migration `20261106120000_add_rewarded_ad_attempts.sql` application status unverified — operator must apply.
- AdMob dashboard SSV URL registration is a manual step (see §5).

## 9. Known limitations

- No instrumentation/device test run available in this environment.
- UMP consent reduces ad availability for non-consenting users as required; the app remains fully usable without ads.
- The Android app still has no native video-editing/render pipeline; this task only adds the rewarded-credit flow.
- SSV callback URL registration and production ad-unit configuration are manual AdMob dashboard steps.
