# Releases

Release notes and version history are maintained here and mirrored on the website `/release-notes` page and the Downloads page (via the configured release source).

## 0.1.0 (2026-10-24) — Initial source release [historical]

This release predates the 0.2.0 Windows removal. It is retained for history only; the Windows desktop application no longer exists in the product.

- Public website, admin dashboard scaffold, Supabase schema + RLS
- Windows desktop application source (Electron) with HyperFrames render adapter — **removed in 0.2.0**
- Android application source (Kotlin/Gradle)
- Build, test, and packaging scripts for all platforms at the time
- Documentation: architecture, design system, security, testing, deployment, troubleshooting
- HyperFrames proof of concept verified (MP4 render, 1920x1080, 10s, 30fps) for the former desktop path

No binaries included. Build locally with the provided scripts.