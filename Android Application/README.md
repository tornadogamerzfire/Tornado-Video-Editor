# Tornado Video Editor — Android Application

Kotlin + Gradle Android application. Android is the only supported application platform. Implemented: email/password auth + session persistence, server-authoritative credit display, optional rewarded ads (SSV backend), local project management (create/open/rename/delete/restore), Storage Access Framework media import with automatic labeling and thumbnails, Gemini chat editing with validated plans, and local MP4 export (WebView composition → MediaCodec H.264/AAC → MediaMuxer; native moving-video decoding and real audio mixing). Not yet release-ready: signed release artifacts and on-device end-to-end acceptance suite. Authentication is email/password only (Google OAuth removed from product scope). The former Windows desktop application was removed from the product.

**Verified on 2026-11-03:** `gradlew.bat testDebugUnitTest assembleDebug assembleRelease` succeeded, and `Converter app.bat` completed all 9 steps. The debug APK is 5,780,013 bytes; the release APK is 4,722,886 bytes and is **unsigned**.

## Prerequisites

- JDK 17 or newer. Android Studio JBR 21.0.7 was used here. Set `JAVA_HOME` to that JDK; the Gradle wrappers honor it.
- Android SDK platform 34 and build tools 34.
- `ANDROID_HOME` or `ANDROID_SDK_ROOT` set, or `local.properties` containing `sdk.dir=...`.
- Network access on the first Gradle run (Gradle 8.10 and Android plugin dependencies).

Do not rely on `java` from `PATH`: on the audit machine it was Oracle Java 8, which is below the required level. Set `JAVA_HOME` explicitly.

## Commands

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = 'C:\Users\<you>\AppData\Local\Android\Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

# Unit tests + debug + unsigned release APKs
.\gradlew.bat testDebugUnitTest assembleDebug assembleRelease

# Package: runs `gradlew test` + `assembleRelease`, copies APKs to ../Application/Android,
# and regenerates version.json + SHA256.txt
.\Converter app.bat
```

The converter copies the release APK and, when present, the debug APK; it then runs `scripts\write-android-metadata.ps1` over `../Application/Android`. To refresh the debug artifact, run `assembleDebug` before the converter.

## Configuration

- `minSdk 24`, `targetSdk 34`, `compileSdk 34`, `applicationId com.tornado.videoeditor`, version `0.1.0`, `versionCode 1`.
- Android does not read the website `.env`. The tracked `.env.example` is a template only; Gradle configuration belongs in `local.properties` or environment variables.
- Never put a Supabase service-role key, `API_ENCRYPTION_KEY`, or Gemini key in the APK or resources. Privileged calls must go through Edge Functions.

## Rendering

Local MP4 export is implemented: a HyperFrames-compatible HTML composition is rendered in the system WebView, while video clips are decoded natively (MediaExtractor + MediaCodec, rotation-aware) and composited per frame; imported audio is decoded, resampled, mixed with per-track volume/fade, and encoded to AAC; everything is muxed into MP4 with MediaMuxer. No Node.js, FFmpeg, cloud, or paid service is used. See `docs/HYPERFRAMES_ANDROID_FEASIBILITY.md` for the design and remaining device-verification checklist.

## Release signing

No keystore or signing configuration is present. `assembleRelease` therefore produces `app-release-unsigned.apk`. To distribute:

1. Create a keystore locally and keep it outside the repository.
2. Add a local signing configuration and read passwords from environment variables or an ignored properties file.
3. Rebuild the release APK, verify the certificate, and publish the SHA-256 checksum.

Do not commit keystores or passwords, and do not upload the unsigned APK to a store.

## Artifacts

`../Application/Android/` contains the built APKs, `version.json`, and `SHA256.txt`. Hashes and sizes are recorded in `../docs/FINAL_CODEBASE_AUDIT.md` and `../README.md`.

## Testing limits

- The only unit test is a JUnit sanity test.
- No instrumentation test, emulator run, on-device launch, auth flow, credit flow, or render was executed.
- The release APK is unsigned and cannot be treated as a store-ready release.
- Live Supabase and Gemini behavior is **not verified** (see `../docs/SUPABASE_INTEGRATION_HANDOFF.md`).
