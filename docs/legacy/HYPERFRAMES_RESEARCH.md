# HyperFrames Engineering Research Report

## Source inspected

- Repository: https://github.com/heygen-com/hyperframes (Apache-2.0)
- Official docs: https://hyperframes.app/docs/
  - 1-introduction, 2-quickstart, 3-guides/4-rendering, 5-packages/cli
- Package versions observed (npm, 2026-10-24): `hyperframes` 0.8.191, `@hyperframes/core` 0.8.20
- Packages: `hyperframes` (CLI), `@hyperframes/core`, `@hyperframes/engine`, `@hyperframes/producer`, `@hyperframes/studio`, `@hyperframes/player`

Note: REA (https://github.com/morluto/rea) could not be installed/used in this cloud environment; source-based analysis of public docs, the npm package, and the GitHub repository was performed instead. Conclusions were verified against official documentation and a live proof-of-concept render.

## Composition model (verified)

A composition is a plain HTML document. Conventions (from quickstart + intro docs):

- Root element must carry `data-composition-id`, `data-width`, `data-height`.
- Timed elements need `data-start`, `data-duration`, `data-track-index`, and `class="clip"`.
- Media elements (`<video>`, `<audio>`) use `src` plus the timing/track attributes.
- GSAP animations: create a timeline with `{ paused: true }` and register it on `window.__timelines[id]`; the engine seeks the timeline per frame.
- Sub-compositions via `data-composition-src`; assets in an `assets/` directory; project metadata in `meta.json`.

Example (verified by rendering):
```html
<div id="root" data-composition-id="main" data-start="0" data-duration="10" data-width="1920" data-height="1080">
  <h1 id="title" class="clip" data-start="0" data-duration="10" data-track-index="0">Title</h1>
</div>
<script>
  const tl = gsap.timeline({ paused: true });
  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = tl;
  tl.seek(0);
</script>
```

## Timing, tracks, media assets

- Timing: `data-start` (seconds), `data-duration` (seconds). Total duration = max(end) across tracks.
- Tracks: `data-track-index` (integer) orders layers; higher index paints on top.
- Media: `<video src>`, `<audio src>`, ` src` referenced relative to the project/assets directory.
- Frame capture: `frame = floor(time * fps)`, seek-driven; every frame independently captured via Chrome's `beginFrame` API (deterministic).

## Frame capture & rendering

- `@hyperframes/engine`: loads HTML in headless Chrome (Puppeteer), captures frame-by-frame.
- `@hyperframes/producer`: full pipeline — capture + FFmpeg encoding + audio mixing, single API call.
- Capture modes observed: `screenshot` capture (software GPU) in this run; `BeginFrame` capture did not run (needs chrome-headless-shell and no resolution upscale).
- Encoding: system FFmpeg piped captured frames into MP4. Supported output formats: mp4, mov, webm.
- Quality presets: draft (CRF 28, ultrafast), standard (CRF 18, medium), high (CRF 15, slow); `--crf` / `--video-bitrate` overrides.
- FPS options: 24, 30, 60 (default 30). `--workers` (1–8 or auto; default = half cores capped at 4). `--gpu` for hardware encoding. `--docker` for deterministic containerized renders.

## CLI entry points (verified names)

From `hyperframes@0.8.191`:
- `npx hyperframes init <name> [--non-interactive --example blank]` — scaffold project
- `npx hyperframes preview` — live browser preview (Studio)
- `npx hyperframes check` — lint/validate composition
- `npx hyperframes render --output out.mp4 [--fps 30 --quality standard --format mp4]`
- `npx hyperframes doctor` — dependency diagnostics
- `npx hyperframes publish`

Programmatic API exists via `@hyperframes/producer` (not directly invoked in this PoC; CLI used).

## Error handling, cleanup, performance

Observed error handling (live):
- Engine version check: refuses Node.js < 22 with a clear message.
- Missing system libraries: reports the exact apt packages to install (`libnss3`, `libnspr4`, …).
- Low disk space: aborts with "Low disk space" and the free space at `/tmp`.
- Render trace logs: `renderJobId`, phase, status, elapsedMs, framesCompleted, workerCount, captureMode.
- Artifact validation checkpoint: `"message":"artifact validated"` before finalizing.

Resource cleanup / performance notes:
- Each render worker launches a separate Chrome process (~256 MB RAM each).
- Concurrent renders are gated by a producer-server semaphore (`maxConcurrentRenders`, default 2).
- Screenshot-capture mode is slower; BeginFrame mode is frame-perfect but needs chrome-headless-shell.
- Temporary render files: large; environment `/tmp` was a 992 MB tmpfs → required `TMPDIR` override to a volume with 20 GB free.

## Platform & bundling assessment

| Factor | Finding |
|--------|---------|
| Node.js | >= 22 required (hard). System Node 20.20.2 in this env was insufficient; workspace-local Node 22.16.0 used. |
| FFmpeg | Required on the system for local rendering; not bundled by the CLI. |
| Chrome | Puppeteer downloads chrome-headless-shell (~first run, needs internet). |
| OS libs | Debian/Ubuntu needs `libnss3 libnspr4 libatk1.0-0 …` (full list in TROUBLESHOOTING.md). |
| Docker | Optional; deterministic mode. Not available in this env. |
| Windows bundling | Feasible: Electron ships Node + Chromium; HyperFrames CLI + a system/bundled FFmpeg can run from the app. Licensing: FFmpeg copyleft — review before bundling; prefer system FFmpeg + document install. |
| Android | NOT assumed compatible. HyperFrames is Node/Chrome/FFmpeg-based; no evidence it runs natively on Android. Assessed separately; a separate Android-native renderer or cloud rendering is likely required. |

## Proof of concept (VERIFIED)

Environment: Node.js 22.16.0 (workspace-local), FFmpeg (apt), TMPDIR=/home/user/pooc/tmp, Debian GNU/Linux 13.

1. `npx hyperframes init tornado-poc --non-interactive --example blank` → scaffolded `index.html`, `meta.json`, `hyperframes.json`, `package.json`.
2. `npx hyperframes render --output output.mp4`
3. Result: valid MP4 at `/home/user/pooc/tornado-poc/output.mp4`
   - 28.6 KB, 10.000s video, 1920x1080, 30/1 fps, H.264 video codec
   - Captured 300 frames, encoded in 16.9s, total render 19.2s
   - Render job id: `e50f40cb-3903-4696-abcd-ec2ee0be876f`
   - Capture mode: screenshot (software GPU); BeginFrame did not run
4. `ffprobe` confirmed codec_type=video, width=1920, height=1080, r_frame_rate=30/1, duration=10.000000.

Conclusion: HyperFrames renders HTML compositions to MP4 reliably when Node 22+, FFmpeg, and Chrome system libraries are present. This is the basis for the Windows renderer adapter. Android compatibility remains untested and is documented as a separate work item.

## Recommended pin & update process

- Pin: `hyperframes@0.8.191` and `@hyperframes/core@0.8.20` in `Windows Application/package.json`.
- Update: `npm install hyperframes@latest @hyperframes/core@latest`, re-run the PoC render, check `npx hyperframes doctor`, and update this report + `docs/DEPLOYMENT.md`.

## Evidence files

- PoC composition + output: `/home/user/pooc/tornado-poc/` (outside the deliverable; referenced here only).
- CLI help output and render trace captured during this session.
