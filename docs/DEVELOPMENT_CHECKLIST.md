# Tornado Video Editor — Development Checklist

Status labels: DONE / IN PROGRESS / BLOCKED / NOT VERIFIED / N/A

Phase 1 — Repo audit (2026-11-04)
- [x] Inspect repo layout: Website, Windows Application, Android Application, supabase, docs, tools, releases
- [x] Review existing audit docs (FINAL_CODEBASE_AUDIT, SUPABASE_INTEGRATION_HANDOFF, SECOND_PASS_REPAIR_REPORT)
- [x] Review package.json / dependency versions per app
- [x] Review Supabase migrations (001_initial, 002_stage_c_security_hardening) and RLS/grants
- [x] Review all 9 Edge Functions + _shared/utils.ts
- [x] Review Windows Electron main/preload/renderer, validation, runtime discovery, HyperFrames adapter, editing-plan parser
- [x] Review website pages, admin panel, supabase client, auth hook
- [x] Review Android scaffold (Kotlin)
- [x] Check environment for provided secrets (none present yet) and tools (Node 24.14, FFmpeg 9.0.2, Chrome, Android SDK)

Phase 2 — Supabase integration
- [x] Configure Website/.env with real project URL + publishable key (public only)
- [x] Configure Windows Application/.env with real project URL + publishable key (public only)
- [x] Add accurate Supabase TypeScript database types (supabase/database.types.ts + synced copies)
- [x] Validate client config/error handling (both apps type-check; Windows App test made env-independent)
- [x] Document secret setup (service role, encryption key, Gemini) — BLOCKED until user provides secrets
- [ ] Live auth/RLS/function verification — BLOCKED until secrets + deployment

Phase 3 — Gemini AI integration
- [ ] Real provider request — BLOCKED (no GEMINI_API_KEY)
- [x] Editing-plan pipeline unit coverage (existing tests pass)
- [ ] TTS verification — BLOCKED

Phase 4 — Editing/rendering
- [x] Run packaged render smoke (MP4 verification: H.264/AAC 1920x1080 30fps 3.000s PASS)

Phase 5 — Windows app improvements
- [x] Device registration on sign-in (with unit tests)
- [x] Password reset affordance
- [x] UI/UX audit fixes (responsive/status/controls reviewed; no feature removal)

Phase 6 — Website/admin
- [x] Admin audit-log view (admin-audit-logs Edge Function + page)
- [x] Sign-in: add password reset link
- [x] Verify download links / artifact metadata (no invented releases; hashes recorded)

Phase 7 — Android
- [x] Keep buildable; document limitations (README/handoff wording)
- [x] Re-run gradle tests + builds (BUILD SUCCESSFUL)

Phase 8 — Tests/builds/package
- [x] Website tests + production build (12 tests PASS)
- [x] Windows tests (23), build, package, packaged UI smoke (9/9), render smoke (8/8)
- [x] Android tests + APKs
- [x] Edge Function bundle check (10/10)

Phase 9 — Security audit
- [x] Re-scan for secrets (scan-secrets.mjs: no high-risk findings)
- [x] Confirm no service-role key in clients (public-only .env)
- [x] Harden CORS notes in docs (handoff notes wildcard CORS for production)

Phase 10 — Documentation & handoff
- [x] Update README, audit, handoff, testing, security, deployment, guide, changelog
- [x] Final report (delivered 2026-11-04)

Phase 11 — Windows removal + Android/Website-only product (2026-11-06)
- [x] Apply Supabase patch (migration 20261105104123 + admin-releases/admin-announcements Edge Functions) verbatim; types updated to Android/Web
- [x] Delete Windows Application/, Application/Windows/, Windows-only audit artifacts; move HyperFrames research to docs/legacy/
- [x] Root config cleanup (package.json, .env.example, .gitignore, tools, LICENSES.md)
- [x] Website converted to Android-only messaging + release management; Terms updated
- [x] Android wording updated (no code changes)
- [x] Docs rewritten for Android + Website architecture; changelog/releases labelled historical
- [x] Verification: edge bundle 10/10, website tests/build, Android builds, secret scan, Windows reference scan

Current date for evidence: 2026-11-06

