# HyperFrames on Android — Feasibility Investigation & Rendering PoC

**Date:** 2026-11-28 · **Status:** Investigation + isolated proof of concept implemented; on-device MP4 verification pending physical-device run.

## 1. HyperFrames runtime facts (verified)

Source: `hyperframes@0.8.191` npm metadata (registry), official docs, legacy research report.

| Requirement | Detail | Android availability |
|---|---|---|
| Node.js | `>= 22` (hard `engines` gate) | No first-class runtime; community embedded options (nodejs-mobile) exist but are not drop-in for the CLI/producer architecture |
| Browser | Puppeteer drives a Chromium executable (chrome-headless-shell, `puppeteer-core@^25`) | Not launchable from an Android app; Chrome-for-Android is not a headless executable; no supported Android headless-shell |
| FFmpeg | Required on the system (`@hyperframes/producer` pipes frames to FFmpeg) | Available via third-party builds (ffmpeg-kit), GPL/LGPL licensing burden, ~20–40 MB per ABI |
| Capture model | Per-frame seek (`tl.seek(t)`), Chrome `beginFrame` capture | Not available to apps; WebView has no CDP/beginFrame API |
| Runtime model | Node server process + spawned browser subprocess | Contradicts Android app process model |

**Conclusion: the HyperFrames CLI/engine/producer cannot run unmodified on Android.** This is a hard blocker, not a configuration issue.

## 2. Preserving the HyperFrames composition model on Android

The **composition contract** is portable: plain HTML + CSS, root `data-composition-id/width/height/start/duration`, timed layers with `data-track-index`, and a timeline object (GSAP `window.__timelines[id].seek(t)` in HF; our PoC exposes the same semantic as `window.__seek(t)`).

The PoC replaces only the **capture/encode half**:

```
HTML composition (HyperFrames contract)
   → Android system WebView (Chromium) renders + draws per frame
   → Bitmap capture (software canvas)
   → MediaCodec H.264 encoder (hardware where available)
   → MediaMuxer → local MP4
   (optional PCM tone audio → AAC encoder → muxed)
```

No Node.js, Puppeteer, FFmpeg, network service, or bundled Chromium. APK stays small because the browser engine is the platform WebView.

## 3. Feasibility approaches compared

| Approach | Offline | Video quality | Dev complexity | APK size | Device compat | Operating cost | vs original requirement |
|---|---|---|---|---|---|---|---|
| **Adapt HF for Android (WebView + MediaCodec)** — implemented as PoC | ✅ local | Good (hardware H.264; WebView rendering fidelity) | Medium | ~+0.5–1 MB (no bundled runtime) | Broad (WebView + MediaCodec AVC on API 24+) | None | Preserves composition model; adapts the render engine adapter (approved investigation option) |
| Native Android rendering (e.g., custom Canvas/OpenGL + MediaCodec) | ✅ | Good, but re-implements composition/timeline engine instead of preserving HF documents | High (duplicate engine) | Small | Broad | None | Replaces HF engine — needs approval |
| Cloud HyperFrames rendering (HF's own `@hyperframes/aws-lambda` / GCP run) | ❌ requires network | High (Chrome + FFmpeg on servers) | Low-Moderate (deploy server) | Minimal client | Broad | Per-second compute + egress | Contradicts local-only/offline requirement; paid infrastructure; not approved |

## 4. PoC implementation (this repository)

- `app/src/main/java/com/tornado/videoeditor/rendering/HyperFramesComposition.kt` — pure composition builder (HF document contract), sample image asset generated in-app, `__seek` timeline.
- `app/src/main/java/com/tornado/videoeditor/rendering/RenderPipeline.kt` — WebView → Bitmap → MediaCodec (H.264 + AAC) → MediaMuxer → MP4.
- `app/src/main/java/com/tornado/videoeditor/PoCRenderActivity.kt` — isolated test screen; `MainActivity` has a "Render test video (PoC)" entry.
- Unit tests: `HyperFramesCompositionTest` (5 tests).

### Expected output properties
3.0 s, 720×1280, 30 fps, H.264 (Baseline-compatible profile via MediaCodec), optional AAC audio, MP4 saved to `getExternalFilesDir(MOVIES)/tornado-poc-<timestamp>.mp4`.

## 5. How to verify on a physical device

1. Install the debug APK (path + SHA-256 below).
2. Open the app → **Render test video (PoC)**.
3. Wait for render (3 s of video; expect the 720×1280 surface to encode quickly on hardware).
4. The activity reports: SUCCESS (file path, size, resolution, FPS, duration, codec, audio present). If it reports FAILED, capture the message.
5. Verify playback: open the MP4 in a player; check duration ≈ 3 s, animated zoom + title fade + caption appear, and it loops fine.
6. Optional: copy the MP4 off-device (`adb pull`) and run `ffprobe` for container/codec/duration confirmation.

## 6. Measured performance

Not yet measured: no physical device connected in this environment. After the device run, record: render wall-time, peak memory (Android Studio profiler), MP4 size, and `ffprobe` metadata. No fabricated numbers.

## 7. Licensing

- `hyperframes` is Apache-2.0; we copied no HyperFrames code (the composition format is an open, documented convention).
- MediaCodec/MediaMuxer/WebView are Android platform APIs; no third-party binaries bundled.
- No FFmpeg dependency in the PoC (avoids GPL/LGPL bundling).

## 8. Remaining implementation steps (after PoC acceptance)

1. On-device render verification + measurements (above).
2. Replace the sample composition with the real Gemini-produced editing-plan → composition adapter (clips, captions, assets, GSAP-like timelines).
3. Add real media import (Storage Access Framework) instead of the generated sample asset.
4. Convert `window.__seek` timeline to match HF's `data-start/data-duration` contract per clip and expose progress/cancel from the renderer.
5. Move renderer behind the existing `RenderAdapter` interface so future engines are swappable.
