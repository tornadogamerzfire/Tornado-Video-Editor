# Completion Pass Evidence — 2026-11-06 (Windows removal, Android + Website-only)

## Scope

Executed Phases A–G of the approved Windows-removal plan:
- Applied the Supabase cleanup patch verbatim (migration `20261105104123_remove_windows_platform_support.sql` + `admin-releases`/`admin-announcements` Edge Functions with per-function `_shared/utils.ts` copies).
- Removed the Windows application, artifacts, and Windows-only audit files.
- Converted website messaging/release management to Android-only.
- Updated docs; historical records labelled.
- No AdMob/SSV work. No live Supabase changes.

## Supabase patch

| File | SHA-256 |
|---|---|
| `supabase/migrations/20261105104123_remove_windows_platform_support.sql` | `66CFD7F83567CA6BE54296A2FF61DF8F07800482CE88D2E069ED4342EE482C99` |
| `supabase/functions/admin-releases/index.ts` | `FCCD225A573BF9644A5D34D18E1DB523048E580EA94A6E6812B42698BEAB9BF0` |
| `supabase/functions/admin-releases/_shared/utils.ts` | `B649225349B67655D020D95EC3B78C1353896B9D866502F37E4B909208AD58FE` |
| `supabase/functions/admin-announcements/index.ts` | `EF46CBA9E4A3CF2F7C825C385C340B3151D6940F568FED4A198B2CD7FA35AAD6` |
| `supabase/functions/admin-announcements/_shared/utils.ts` | `B649225349B67655D020D95EC3B78C1353896B9D866502F37E4B909208AD58FE` |

Source hashes matched the delivered patch after copying. Migrations `001`/`002` unchanged.

## Deletions

- `Windows Application/` (entire directory, ~1,052 MB including node_modules/dist/release).
- `Application/Windows/` (installer, previous installer, README, version.json, SHA256.txt).
- `docs/audit/`: windows-build.log, windows-test.log, windows-package.log, windows-ui-smoke.json, windows-render-smoke.json, windows-render-smoke.mp4, smoke-out.log, smoke-err.log, smoke-render-out.log, smoke-render-err.log, asar-list.txt.
- Root `package.json` Windows scripts; `.env.example` Desktop section; `.gitignore` Electron block; LICENSES.md Windows dependency entries.
- Website Windows messaging (Home, Features, Downloads branch, ReleaseNotes bullets, DocsFaq, admin releases/announcements options, SEO meta, Terms FFmpeg/HyperFrames mention).
- `docs/engineering/HYPERFRAMES_RESEARCH.md` moved to `docs/legacy/HYPERFRAMES_RESEARCH.md` (historical).

## Verification

| Check | Result |
|---|---|
| Supabase Edge Function bundling | PASS — 10/10 (esbuild) |
| Website type check (`npm run lint`) | PASS |
| Website tests (`npm test`) | PASS — 14 tests, 6 files |
| Website production build (`npm run build`) | PASS |
| Android `testDebugUnitTest assembleDebug assembleRelease` | PASS — BUILD SUCCESSFUL, 2m4s (Kotlin recompiled with updated comments) |
| Secret scan (`tools/validation/scan-secrets.mjs`) | PASS — no high-risk findings; only expected publishable key in gitignored `Website/.env` (INFO) |
| Windows reference scan (`tools/validation/scan-windows-refs.mjs`) | PASS — no actionable references; only labelled historical/generic hits |
| Supabase functions grep for `windows` | PASS — zero matches |

## Final artifacts (Android)

```
Application/Android/app-debug.apk         5,780,013 bytes
Application/Android/app-release-unsigned.apk  4,722,886 bytes
```

(Sizes/hashes match the previously published artifact set; release APK remains unsigned.)
