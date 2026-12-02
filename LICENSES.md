# Third-party dependency licenses

This file lists the known third-party dependencies used or referenced by Tornado Video Editor,
their license identifiers, and known attribution / distribution obligations.

**Important:** This is a research record compiled during project generation. Versions must be
pinned and re-verified against `package.json`, `build.gradle`, and lockfiles before any
release. Do not assume every dependency is freely redistributable in every packaging
configuration.

## Application code

| Dependency | Role | License (as published) | Notes / obligations |
|------------|------|------------------------|---------------------|
| React | UI framework (website) | MIT | Copyright notice + license copy |
| TypeScript | Language / type checker | Apache-2.0 | — |
| Vite | Build tool / dev server (website) | MIT | — |
| react-router-dom | Routing (website) | MIT | — |
| @supabase/supabase-js | Supabase client | MIT | — |
| Vitest | Testing (website) | MIT | — |
| @testing-library/* | UI testing (website) | MIT | — |

## Android

| Dependency | Role | License | Notes |
|------------|------|---------|-------|
| Kotlin | Language | Apache-2.0 | — |
| Android SDK / build-tools | Platform | various (Google) | review Google Play SDK terms |

## Design assets

| Dependency | Role | License | Notes |
|------------|------|---------|-------|
| UI UX Pro Max (reference) | Design-system guidance | referenced only | not copied into this project |
| Fonts / icons | TBD at build | TBD | select openly licensed fonts before release |

## Obligations summary

- Include license text and copyright notices for MIT/Apache/BSD dependencies in the distributor documentation or an "About / Third-party notices" screen.
- Do not redistribute Google-branded SDKs (AdMob, Play Services) beyond their own terms of service.

## Verification step before release

Run a dependency/license inventory (`npm ls`, `npm audit`, Gradle `dependencies` report) and reconcile this file against the actual pinned versions.
