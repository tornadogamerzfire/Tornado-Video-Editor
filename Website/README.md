# Tornado Website

Public React + TypeScript + Vite site with a protected `/admin` dashboard.

## Scripts
- `Website Run.bat` — dev server
- `Website Build.bat` — tests, TypeScript type check, production build (`dist/`)
- `Website Test.bat` — automated tests

For reproducible local setup, run `npm ci` from this directory. The batch scripts also use `npm ci` when required executables are missing, so an interrupted install does not pass merely because `node_modules/` exists.

## Prerequisites
- Node.js 22 or later (`npm ci` checks the lockfile and installs the declared dependency tree).

## Configuration
Copy `Website/.env.example` to `Website/.env` and add:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_RELEASE_SOURCE_URL` (optional; Downloads page metadata)

Never commit real keys. Supabase service-role keys and Gemini secrets are server-side only.

## Database
Apply `..\supabase\migrations\001_initial.sql` to your Supabase project. Authentication is email/password only: enable Email, signup, and email confirmation in Authentication > Providers (Google/other social providers disabled). Seed at least one administrator in `admin_roles` through the reviewed bootstrap flow.

## Status
Implemented and buildable. Live data requires Supabase configuration.