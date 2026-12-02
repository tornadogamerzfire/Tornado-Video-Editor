# Website Deploy Guide

## Build

Run `Website Build.bat` (or `cd Website && npm run build`). This runs type checks, tests, and the Vite production build, outputting static assets to `Website/dist/`.

## Deploy (static hosting)

Deploy the `Website/dist/` folder to any static host:

- **Vercel:** connect the repository, set build command `npm run build`, output directory `Website/dist`, or import the folder directly.
- **Netlify:** same settings; publish directory `Website/dist`.
- **GitHub Pages:** push `Website/dist/` to a `gh-pages` branch or use the Vite `base` config for subdirectory hosting.
- **Cloudflare Pages:** connect repo, build command `npm run build`, output `Website/dist`.
- **S3 + CloudFront:** upload `Website/dist/` contents to the bucket root.

No traditional web server is required.

## Environment variables

Public (safe in the static build):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Do NOT include Supabase service-role keys or Gemini API secrets in the static build. Privileged server-side operations use Supabase Edge Functions with secrets stored in the Supabase Dashboard.

## Release source for Downloads page

The Downloads page reads `app_releases` rows where `status = 'published'` through Supabase RLS. Publish release records via the admin panel (`/admin/releases`). Only absolute HTTP(S) `download_url` values render as links, and only rows that exist are listed — no version numbers are invented.

## Checklist before deploy

- [ ] `npm run build` succeeds locally
- [ ] `.env` contains only public values (no secrets)
- [ ] Supabase migrations applied; Email provider enabled with confirmation; Google/other social providers disabled
- [ ] Edge Functions deployed (`supabase/scripts/deploy-functions.cmd`) and `app_releases` has published rows, or the Downloads page shows its empty state
