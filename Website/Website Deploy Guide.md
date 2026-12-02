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

For Cloudflare Pages, set the root directory to `Website`, the build command to
`npm run build`, the output directory to `dist`, and use Node.js 22.12 or newer.
The Vite build emits the stylesheet, JavaScript bundle, and Tornado mark into
`dist/`; Cloudflare Pages serves React Router paths through its SPA fallback.
The signed Android download is served from
`public/apk/tornado-video-editor.apk` at
`/apk/tornado-video-editor.apk`. The `public/_headers` file sets the APK MIME
type, attachment filename, and `nosniff` header; Vite copies both into `dist/`.
Pages serves this existing static asset instead of the SPA fallback. Verify the
deployed URL returns the APK binary before publishing its Supabase release.

## Environment variables

Public (safe in the static build):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Do NOT include Supabase service-role keys or Gemini API secrets in the static build. Privileged server-side operations use Supabase Edge Functions with secrets stored in the Supabase Dashboard.

## Release source for Downloads page

The Downloads page reads `app_releases` rows where `status = 'published'` through Supabase RLS. Publish release records via the admin panel (`/admin/releases`). The public page requires an HTTPS `.apk` URL, positive file size, SHA-256 checksum, and publication date; incomplete records are not shown. Confirm the APK is signed with the existing approved identity and has passed device acceptance testing before publishing. Debug and unsigned builds must never be published.

## Checklist before deploy

- [ ] `npm ci`, `npm run test`, `npm run lint`, and `npm run build` succeed locally
- [ ] `.env` contains only public values (no secrets)
- [ ] Supabase migrations applied; Email provider enabled with confirmation; Google/other social providers disabled
- [ ] Edge Functions deployed (`supabase/scripts/deploy-functions.cmd`) and `app_releases` has published rows, or the Downloads page shows its empty state
