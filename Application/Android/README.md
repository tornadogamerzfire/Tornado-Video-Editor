# Android output

Build artifacts copied here by `Android Application\Converter app.bat`. The folder is a local delivery area, not a store-ready release.

## Current artifacts

| File | Size | SHA-256 | Status |
|---|---:|---|---|
| `app-debug.apk` | 10,130,793 bytes | `53fb72aa7230fbd44ce897f5cdbccd72c8550c5184988dc2f71a31f45f2289b3` | Debug-signed (APK Signature Scheme v2); device testing only. Google test AdMob IDs; Supabase URL+publishable key baked in; full editor build; email/password-only auth (sign-up, forgot password) with Keystore-encrypted session |
| `app-release-unsigned.apk` | 8,390,297 bytes | `8dbcf29ba4d624747796a4e99b0c4e6f34cb7922b719ba03b6b8a3dffd225ee4` | **Unsigned**; production AdMob IDs; not distributable until signed |

Built 2026-12-02 from `Android Application` with JDK 21 and Android SDK 34.

`version.json` records the application ID, version, version code, build time, artifact list, and signing state. `SHA256.txt` contains one checksum per APK with its byte size.

## Regenerate

```powershell
cd "Android Application"
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = 'C:\Users\<you>\AppData\Local\Android\Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
.\gradlew.bat testDebugUnitTest assembleDebug assembleRelease
.\Converter app.bat
```

The converter copies the release APK, copies the debug APK when it exists, and runs `scripts\write-android-metadata.ps1` over this directory. The metadata script hashes every `*.apk` present, so remove stale APKs manually before regenerating if you need an exact artifact set.

## Security

`Application/Android/` must never contain `.env` files, keystores, signing passwords, or server keys. The release APK is unsigned; configure signing locally before any public distribution. The Android app is a functional scaffold and is not yet a release-ready feature-complete editor.
