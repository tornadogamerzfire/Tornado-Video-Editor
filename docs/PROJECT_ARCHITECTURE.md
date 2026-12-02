# Tornado Video Editor — Architecture

## Overview

Tornado Video Editor is an AI-powered video editing product with three surfaces:

1. **Public website** — static React + Vite frontend; marketing/download pages plus a protected `/admin` dashboard.
2. **Android application** — Kotlin native; the supported application platform.
3. **Managed backend** — Supabase (Auth, PostgreSQL, RLS, Edge Functions for privileged operations).

The former Windows desktop application was removed from the product in version 0.2.0. Historical references to it remain only in clearly labelled release records and archived research (`docs/legacy/HYPERFRAMES_RESEARCH.md`).

## Guiding principles

- **Local by default:** projects, media, chat history, compositions, checkpoints, and exported videos stay on the user's device. Nothing is uploaded to Supabase without an explicit feature and user consent.
- **Secrets never in bundles:** Supabase service-role keys and Gemini API keys never appear in frontend code, Android resources, logs, or distribution archives.
- **Privileged operations server-side:** credit transactions, admin actions, model configuration changes, and reward validation are performed by Supabase Edge Functions, never trusted to the client.
- **Platform-appropriate:** Android is the only application client; the website is the public/admin surface. No browser/FFmpeg rendering assumption is carried over from the former desktop app.
- **Honest status:** unfinished work and known limitations are recorded explicitly; nothing is claimed as working that has not been verified.

## Component boundaries

### Public website (`Website/`)
- React 18 + TypeScript + Vite, static build deployable to static hosting.
- `react-router-dom` routing: home, features, how-it-works, downloads, docs/faq, release notes, privacy, terms, support, sign-in/account.
- `@supabase/supabase-js` for permitted frontend operations (sign-in, profile reads within RLS).
- CSS modules / design tokens per `docs/design/DESIGN_SYSTEM.md`.
- Protected `/admin` routes: UI hides them, but authorization is enforced server-side (Supabase + RLS + Edge Functions). Admin modules: dashboard, users, AI models, releases (Android-only), announcements, audit logs.
- The Downloads page reads `app_releases` rows with `status = 'published'` and `platform = 'android'`.
- No separate traditional web server; static assets only.

### Supabase backend (`supabase/migrations/`)
- PostgreSQL schema: profiles, user_api_keys, ai_model_configs, user_devices, credit_accounts, credit_transactions, ai_usage_events, app_releases, announcements, announcement_receipts, admin_roles, admin_audit_logs.
- Platform constraints are Android/Web only (`user_devices.platform` ∈ {android, web}; `app_releases.platform` = android; `announcements.target_platform` ∈ {android, all}).
- RLS enabled on all tables exposed through the Data API; least-privilege policies.
- Edge Functions for privileged operations (credit ledger writes, admin actions, rewarded-ad validation).
- Storage is NOT used unless a future feature explicitly needs cloud storage.

### Android application (`Android Application/`)
- Kotlin native; Gradle wrapper; `local.properties` / manifest placeholders for configuration (not a web `.env`).
- Current status: functional scaffold. Auth, credits, Gemini requests, media pipeline, native rendering, and rewarded ads are not yet implemented end-to-end.
- Rendering: a native media pipeline (e.g. Media3 Transformer) or a documented cloud-rendering service is required; nothing is faked.

### AI integration (Gemini)
- Gemini used for AI planning, composition generation, prompt interpretation, and supported voice generation.
- Model IDs configurable via admin panel (Brain High/Balanced/Low, Voiceover High/Balanced, local speech synthesis).
- Users may supply their own Gemini API key; stored encrypted server-side (encryption key outside the database), never returned to the frontend.
- AI request pipeline: authenticate → verify model enabled → check credits → validate → request → record cost → handle failure → return minimal data.
- Idempotency keys prevent duplicate charges on retry.

### Credit ledger
- Server-side credit accounting; users cannot manipulate client-side credit state.
- Credit costs: Brain High 3, Brain Balanced 2, Brain Low 1 per request; Voiceover High 3 / Balanced 2 per 1,000 chars; local music/synthesis = 0.
- Rewarded ads (planned): 10 credits per validated completed ad, max 6 ads/day, max 60 ad-earned credits/day, enforced server-side.

## Data flow (chat-based video creation, planned for Android)

1. User opens a project (local) or creates one.
2. User sends a prompt (e.g. "Create a 30-second promo using Video1 and Image1…").
3. App validates assets, checks model + credits.
4. Secure call to Gemini (via Edge Function with user key or server default) returns a composition plan.
5. Plan validated against available assets and durations.
6. Composition preview (when a renderer exists) and export pending native rendering implementation.

## Interfaces

- `RenderAdapter` (Android) — `compose(project)`, `render(composition, outputPath)`, `cancel()`, `diagnostics()`. Currently `UnsupportedRenderAdapter` reports the limitation.
- `ICreditLedger` — balance/debit/credit implemented server-side via Supabase RPC/Edge Function.
- `IAuthProvider` — Supabase Auth, email/password only (Google/OAuth removed from product scope).
- `IAdRewardValidator` — planned; validates rewarded-ad events server-side; Android AdMob implementation isolated behind this interface.

## Alternatives considered

- Native Android rendering (Media3 Transformer) is the preferred path when implemented. Cloud rendering remains a documented alternative if local native rendering proves impractical on target devices.

## Module dependency direction

```
UI (Android/Website)  -->  Supabase client -->  Supabase (Auth/DB/RLS)
UI (Android/Website)  -->  Credit client   -->  Edge Function   -->  Credit ledger (DB)
Gemini key  -------------------->  Edge Function     -->  Gemini API
```

## Environment notes (this cloud environment)

- Node.js 24.14.0 (website build/test toolchain).
- Android SDK platform 34, build tools 34, JDK 17+ (Android Studio JBR 21).
- No Docker, no Android device/emulator run, no signing certificate/keystore.
- Rewarded ads not yet implemented (no AdMob SDK integration in this version).
- These are documented limitations, not bugs.
