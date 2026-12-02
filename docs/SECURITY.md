# Security

## Secret handling

- Supabase **service-role / secret keys** must never appear in frontend bundles, Android resources, logs, or distributable archives. Use the Supabase publishable (anon) key in client config only, with Row Level Security enforcing access.
- Gemini API keys: users supply their own key through the app UI. Where stored centrally, the key is encrypted with a server-side key-management key kept **outside** the database. Decryption is restricted to the privileged Edge Function. The complete key is never returned to the frontend. Users may replace or remove their key.
- No populated `.env` files are committed. All `.env` files are gitignored. Use `.env.example` templates with `REPLACE_LOCALLY` placeholders.
- The client `.env` files contain only the public Supabase URL and publishable key. A project `service-role` key, Gemini key, or encryption key never belongs there.
- `tools/validation/scan-secrets.mjs` detects accidentally committed secret-bearing material (Gemini keys, service-role secrets, JWT-like tokens, and long base64 blobs). It reports the publishable key in the gitignored `.env` files as INFO only. Run it before zipping or hosting the repo: `node tools/validation/scan-secrets.mjs .`.

## Authentication & authorization

- Email/password sign-in via Supabase Auth (Google/OAuth login removed from product scope). Supabase owns password storage and verification; passwords are never stored or logged client-side.
- Sessions handled by Supabase Auth (PKCE, secure cookies where applicable).
- Administrators are authenticated identities with roles enforced server-side (`admin_roles` table, RLS).
- Ordinary users cannot assign themselves administrator privileges or modify their own credit balances.
- Model configuration changes restricted to authorized administrators.
- Every privileged request validated server-side; sensitive operations rate-limited; audit events recorded in `admin_audit_logs`.

## Database security

- RLS enabled on every table exposed through the Supabase Data API.
- Explicit least-privilege policies; users access only their own permitted records.
- Credit changes use database transactions (atomic); idempotency keys prevent duplicate charges.
- Failed requests, retries, cancellations, and partial outputs follow explicit rules (see credit pipeline).

## Application security

- Website: static build with no secrets; Supabase publishable key only; admin pages render nothing until server-side admin verification succeeds.
- Android: no secrets compiled into the APK; all privileged operations go through Edge Functions; configuration via `local.properties`/Gradle (never committed).
- Output/error sanitization: errors returned to clients contain no stack traces, keys, or internal paths.
- Release integrity: download URL (HTTPS), file size, and SHA-256 checksum validated where available.

## Privacy

- Project media, chat history, compositions, checkpoints, and exports remain local by default.
- No personal media uploaded to Supabase without explicit feature + consent.
- Privacy disclosures for third-party AI processing (Gemini) included in the website Privacy Policy.
- Data retention and diagnostic-data rules in `docs/DEPLOYMENT.md` / Privacy Policy.

## Dependency & license inventory

See `LICENSES.md`.

## Security checklist before release

- [ ] No `SECRET`, `API KEY`, `service-role`, or real key in any committed file (run `tools/validation/scan-secrets.mjs`)
- [ ] `.env.example` contains only placeholders
- [ ] RLS enabled on all Supabase tables exposed via Data API
- [ ] Admin writes go through Edge Functions, not direct client DB writes
- [ ] Android release APK contains no secrets and is signed with a keystore kept outside the repository
- [ ] Rewarded-ad credits are granted only through server-side SSV verification (`admob-ssv-callback`); client callbacks never grant credits
- [ ] SSV signature verification uses Google public keys (cached ≤24h) and rejects invalid/malformed/replayed callbacks
- [ ] No fake/simulated ad rewards in production code paths