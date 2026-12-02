# Design System — Tornado Video Editor

## Source

Guidance drawn from UI UX Pro Max (https://github.com/nextlevelbuilder/ui-ux-pro-max-skill): design-system selection, typography, color palettes, responsive layouts, interaction patterns, accessibility, and UI consistency. Applied to the actual implementation; the skill itself was not copied into the project.

## Visual direction

Modern professional creative tool: dark editing workspace by default with an optional light theme, high-contrast accent for actions, generous whitespace, subtle motion, and clear status feedback. Not a generic admin template.

## Color tokens (CSS custom properties)

Base (dark):
- `--color-bg`: #0b0c10 (app background)
- `--color-surface`: #111318 (panels, cards)
- `--color-surface-elevated`: #181b24 (floating panels, modals)
- `--color-border`: #2a2e3a
- `--color-text`: #e8eaed
- `--color-text-secondary`: #94a3b8
- `--color-text-muted`: #64748b
- `--color-accent`: #6366f1 (indigo primary action)
- `--color-accent-hover`: #4f46e5
- `--color-success`: #22c55e
- `--color-warning`: #f59e0b
- `--color-error`: #ef4444
- `--color-info`: #38bdf8

Light theme overrides surface/text to light values with the same accent; contrast ratio maintained ≥ 4.5:1 for text on backgrounds.

Semantic:
- `--color-panel-border`, `--color-panel-bg`, `--color-chip-bg`, `--color-chip-text`
- `--color-progress-track`, `--color-progress-fill`
- `--color-credit-text` (accent), `--color-credit-low` (error)

## Typography

- Display/headings: `font-family: var(--font-display)` — a clean sans-serif (Inter or system-ui fallback)
- Body/UI: `font-family: var(--font-ui)` — system-ui, -apple-system, Segoe UI, Roboto, sans-serif
- Mono (code, durations, checksums): `font-family: var(--font-mono)` — ui-monospace, SFMono-Regular, Consolas, monospace

Scale:
- `--text-xs`: 0.75rem (12px)
- `--text-sm`: 0.875rem (14px)
- `--text-base`: 1rem (16px)
- `--text-lg`: 1.125rem (18px)
- `--text-xl`: 1.25rem (20px)
- `--text-2xl`: 1.5rem (24px)
- `--text-3xl`: 2rem (32px)

Font weights: 400 regular, 500 medium, 600 semibold, 700 bold.
Line height: 1.4–1.6 for body; 1.2–1.3 for headings.

## Spacing

- `--space-1`: 0.25rem (4px)
- `--space-2`: 0.5rem (8px)
- `--space-3`: 0.75rem (12px)
- `--space-4`: 1rem (16px)
- `--space-6`: 1.5rem (24px)
- `--space-8`: 2rem (32px)
- `--space-12`: 3rem (48px)

## Radii & shadows

- `--radius-sm`: 4px; `--radius`: 8px; `--radius-lg`: 12px; `--radius-full`: 9999px
- Shadows: subtle `--shadow-sm` (0 1px 2px rgba(0,0,0,0.4)), `--shadow` (0 4px 6px rgba(0,0,0,0.3)), `--shadow-lg` (0 10px 15px rgba(0,0,0,0.35))
- Light theme uses lighter shadows with higher alpha on light base.

## Component rules

- Buttons: primary (accent fill), secondary (surface fill + border), ghost (text only), danger (error text/fill). Minimum touch target 44×44 px (mobile) / 36×36 px (dense website controls). Hover/focus/disabled states for every variant.
- Inputs: surface background, border, focus ring = accent, error border = error color, associated label + helper text, `aria-invalid` on error.
- Cards: surface bg, border, radius-lg, padding space-6.
- Badges/chips: small, rounded-full, semibold text-xs, color-coded by status (success/warning/error/info).
- Progress bar: track + fill, animated fill, aria-valuenow/valuemin/valuemax, label outside.
- Empty state: illustration/icon + heading + helper + primary action, centered.
- Loading state: skeleton or spinner + "Loading…" text; never leave a blank screen during async work.
- Success/error toast: auto-dismiss success (3s), persistent error with dismiss + retry action.

## Responsive breakpoints

- `--bp-sm`: 640px (mobile landscape / small tablets)
- `--bp-md`: 768px (tablets)
- `--bp-lg`: 1024px (small laptops)
- `--bp-xl`: 1280px (desktops)

Mobile-first media queries; the Android app follows mobile conventions; the website is fully responsive.

## Motion & transitions

- `--duration-fast`: 150ms; `--duration-base`: 250ms; `--duration-slow`: 350ms
- `--ease-standard`: cubic-bezier(0.4, 0, 0.2, 1)
- Reduced motion: respect `prefers-reduced-motion: reduce` — disable/shorten animations, no autoplaying backgrounds.
- Motion used sparingly: page fade-in, panel slide, progress fill, button press scale. No decorative looping animations.

## Accessibility

- Keyboard navigation: all interactive elements reachable via Tab; visible focus indicators (`focus-visible` ring = accent, 2px).
- ARIA labels on icon buttons; role/aria-valuenow on progress; `aria-live="polite"` for status toasts.
- Color never the only means of conveying state (icons + text + color).
- Contrast: text ≥ 4.5:1 against background; UI components ≥ 3:1.
- Touch targets ≥ 44×44 px on Android; compact website controls keep ≥ 36×36 px hit areas.
- Reduced motion supported.
- Focus order logical and matches visual order.

## Reusable UI patterns (applied)

1. **App shell**: website uses a top bar + content area; the Android app uses a bottom tab bar.
2. **Project/media navigator**: left rail listing projects + imported assets with thumbnails and labels (Image1, Video1, Audio1…).
3. **Chat + preview workspace**: center area; chat messages (user + agent), composition plan card, preview player.
4. **Asset panel**: grid/list of imported media with type badges, duration, local path, missing-file indicator.
5. **Timeline/composition inspection**: track rows with start/duration bars (where feasible).
6. **Render/export panel**: resolution/fps/quality selectors, render button, progress, cancel, output path, diagnostics.
7. **Model + credit strip**: model selector, credit balance, cost per request, ad-earn entry (gated).
8. **Status/recovery feedback**: checkpoint badges, last-saved timestamp, error banner with recovery action.

## Platform adaptations

- Website: responsive cards, hamburger menu on mobile, download cards with Android release badges.
- Android app: mobile-first, bottom navigation, large touch targets, fullscreen preview, chat-optimized input.

## Implementation status

- CSS token file: `Website/src/assets/design-tokens.css` (implemented)
- Android tokens: `res/values/colors.xml`, `themes.xml` (implemented as Kotlin/Android resources)
