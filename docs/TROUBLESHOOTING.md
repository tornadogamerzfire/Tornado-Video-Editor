# Troubleshooting

## General environment

| Symptom | Cause | Fix |
|---|---|---|
| `npm.ps1 cannot be loaded` | PowerShell execution policy | Use `cmd /c "npm ..."` or deliberately change the policy. Do not disable it globally just for this repo. |
| `npm`/`node` not found | Node.js missing or not on PATH | Install Node.js 22+; reopen the shell. Verify `node -v`. |
| Build fails after an interrupted install | Partial `node_modules` | `Website Build.bat` detects missing tools and runs `npm ci`; or remove `node_modules` and reinstall. |
| Paths with spaces break a command | Unquoted path | Quote the whole path, e.g. `cd "Android Application"`. |

## Website / Supabase

- **Downloads page says Supabase is not configured:** set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `Website/.env`, then rebuild. Vite variables are baked into the build.
- **Downloads page is empty:** no `app_releases` rows with `status = 'published'` and `platform = 'android'`, or RLS denies the read. Check the table and policies.
- **Download button is disabled:** the stored URL is not an absolute `http:`/`https:` URL. Relative paths and other schemes are intentionally rejected.
- **Admin page stays on loading / denies access:** the user is signed in but is not an administrator. Admin status is verified server-side through `admin_roles`; there is no client-side promotion.
- **Sign-in button disabled:** Supabase is not configured or the Email provider is not enabled in Authentication > Providers.
- **CORS errors from Edge Functions:** the current functions use wildcard CORS. Confirm the function is deployed and the request uses a Bearer token. Restrict origins before production.
- **RLS or credit errors:** apply exactly one migration path to a development project and follow `docs/SUPABASE_INTEGRATION_HANDOFF.md`. Do not test destructive SQL against production.

## Android application

### Gradle uses the wrong Java

`java` on PATH may be Java 8. Set `JAVA_HOME` to a JDK 17+ (Android Studio JBR 21 works):

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = 'C:\Users\<you>\AppData\Local\Android\Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
.\gradlew.bat --version
```

The wrappers honor `JAVA_HOME`. If `JAVA_HOME` is unset they fall back to PATH.

### SDK not found

Set `ANDROID_HOME` or `ANDROID_SDK_ROOT`, or create `local.properties` with `sdk.dir=...` (use doubled backslashes). `Converter app.bat` skips the APK build when the SDK is absent but still runs tests.

### `X was unexpected at this time` in a `.bat`

An unescaped `)` inside `echo` text within a parenthesized block closes the block early. This caused the converter's old `)` was unexpected at this time.` failure. Escape parentheses as `^(` / `^)` or reword the message. The converter now uses a separate metadata script to avoid a large inline PowerShell block.

### Converter succeeds but metadata is stale

`scripts\write-android-metadata.ps1` hashes every `*.apk` in `Application/Android`. Remove stale APKs before regenerating if you need an exact set. The release APK is unsigned; debug and release hashes are different and must not be interchanged.

## Android sign-in / rewarded-ad issues

- **"Signing in…" never completes:** 0.2.1 and earlier swallowed transport exceptions (DNS/TLS/timeout) and never updated the UI. Install 0.2.2+ where every request returns a terminal state and shows an error. If the problem persists, capture logcat:
  ```bash
  adb logcat -s SupabaseApi MainActivity TornadoApplication AdsInitializer RewardedAdManager
  ```
  Reproduce: launch app → enter email/password → Sign in → wait 20s → press Refresh → tap Watch rewarded ad. Redact tokens/passwords before sharing logs.
- **"Email not confirmed":** confirm the address via the Supabase Auth email before signing in (or disable email confirmation in a development project).
- **"Invalid login credentials":** the account/password is wrong (or the account does not exist — create it first).
- **"Session expired":** the JWT expired; sign in again. REFRESH no longer clears a valid session.
- **Watch rewarded ad does nothing:** the button is intentionally disabled until you are signed in and within the daily limits. Sign in first; if you are signed in and the button is disabled, the 6-ad/60-credit daily cap is reached or ads are unavailable (message shown).

## Secrets

If a secret is exposed: rotate it first, then remove it from history, and re-check the tree. `tools/validation/scan-secrets.mjs` scans the repository; `tools/validation/check-secrets.md` documents the manual procedure. Never paste keys into chat, logs, screenshots, or documentation.

## Getting help

- Supabase: https://supabase.com/docs
- Gemini: https://ai.google.dev/gemini-api/docs
- Android: https://developer.android.com/
