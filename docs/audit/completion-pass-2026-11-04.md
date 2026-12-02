# Completion Pass Evidence — 2026-11-04

> **Historical record.** This evidence predates the 0.2.0 (2026-11-06) Windows removal.
> The Windows application, its installer, and Windows-specific audit artifacts have been
> removed from the repository since this pass ran. The results below are retained for history.

Verified results for the Supabase-facing completion pass. All commands ran on
Windows 11 (10.0.26200), Node v24.14.0, npm via `cmd /c`.

## Website

| Check | Result |
|---|---|
| `npm run lint` (tsc --noEmit) | PASS |
| `npm test` | PASS — 14 tests, 6 files |
| `npm run build` | PASS — Vite production build (431–438 kB JS bundle) |

## Windows application

| Check | Result |
|---|---|
| `npm run lint` | PASS |
| `npm test` | PASS — 23 tests, 7 files (added `deviceRegistration.test.ts`) |
| `npm run build` | PASS — renderer + Electron main/preload |
| `node scripts/package.js` | PASS — NSIS installer produced |
| Packaged UI smoke (`--smoke-test`) | PASS — 9/9 checks |
| Packaged render smoke (`--render-smoke-test`) | PASS — UI 9/9; render 8/8 |

### Artifacts

```
Application/Windows/Tornado Video Editor Setup 0.1.0.exe
  Size:      98,787,716 bytes
  SHA-256:   009bba10c23361350efc6f3865b3cf4ae60b3f382f9f8bae5f060b9b2cc8e262
  Signed:    No
  Previous installer preserved as ...0.1.0.previous.exe
```

Source maps excluded from the packaged `app.asar` (5,696 → 4,947 entries; 0 `.env`/`.map` files).

Render smoke output: `docs/audit/windows-render-smoke.mp4` — H.264/AAC,
1920×1080, 30 fps, 3.000 s, 164,528 bytes.

## Android

```
.\gradlew.bat --no-daemon testDebugUnitTest assembleDebug assembleRelease
```

BUILD SUCCESSFUL; `app-debug.apk` 5,780,013 bytes (SHA-256
`f60f27d644717d4416cebcc835320dc6c5a1df691939163835b0bfba65da4fe4`), `app-release-unsigned.apk`
4,722,886 bytes (SHA-256 `295050e7e2d3e1edb15ae7f4688715ae39c0c3beddd1d1fbca907f12e7d29d4b`).

## Supabase

- All 10 Edge Functions bundle with esbuild (`tools/check-edge-functions.mjs`): admin-announcements,
  admin-audit-logs, admin-dashboard, admin-models, admin-releases, admin-users, credit-transaction,
  gemini-request, rewarded-ad, user-api-key.
- Database types generated from the SQL schema: `supabase/database.types.ts` (synced copies in both
  client apps). Both applications type-check against `createClient<Database>`.
- Public client configuration set: `Website/.env` + `Windows Application/.env` contain
  `VITE_SUPABASE_URL=https://mldarhjhekcaunzabxvb.supabase.co` and the publishable key (gitignored).

## Security scan

`node tools/validation/scan-secrets.mjs .` → no high-risk findings; the publishable key in the
gitignored `.env` files is reported as INFO (expected). No service-role key, Gemini key, or JWT-like
secret appears in the tree.

## Still blocked

- Live Supabase migration/RLS/function deployment and Gemini/TTS calls: require the service-role key
  and Gemini key (user-supplied via secure environment configuration).
- Signed Windows installer and signed Android release: require a certificate/keystore.
