# Design System: Atoman Pure-White Double-Notch Minimal System

Extracted from Atoman-Frontend's approved visual specification (`2026-06-05-flat-paper-ui-design.md`), layout rules (`.claude/rules/design_system.md`), CSS custom properties (`src/style.css`, `src/shared/tokens/`), and core UI primitives (`PButton`, `PInput`, `PContentCard`).

## 1. Visual Theme & Atmosphere

Atoman uses the **Pure-White Double-Notch Minimal System (全白双刻痕极简风)**: an airy, quiet, reading-first light interface built on crisp pure-white surfaces, cool slate grays, hairline borders, and restrained typography. Heavy neo-brutalist black borders, bold display weights, hard drop shadows, warm yellowed paper textures, and stacked decorative cards are explicitly retired.

Hierarchy comes from generous whitespace, alignment, typography scale, subtle cool-gray surface shifts, and selective structural hairlines — never from shadows or thick framing. The application's sole signature visual motif is the **double-notch app frame**: a tiny horizontal hairline notch centered beneath the Topbar and a tiny vertical hairline notch marking the Sidebar–content boundary. (iOS uses a separate native Cupertino design system.)

## 2. Color Palette & Roles

### Primary Foundation
- **Pure White (`#ffffff`)**: Primary background for the app canvas, Topbar, Sidebar, cards, dropdowns, modals, and sheets/drawers (`--a-color-bg`, `--a-color-paper`).
- **Soft Cool Wash (`#f8fafc`)**: Subtle hover state for ghost actions, list rows, and quiet panels (`--a-color-surface`).
- **Muted Cool Surface (`#f1f5f9`)**: Secondary button fills, segmented control tracks, subtle containers, and disabled backgrounds (`--a-color-surface-muted`, `--a-color-disabled-bg`).
- **Soft Hairline (`#e2e8f0`)**: Default light dividers, dropdown/modal/sheet borders, and secondary hover fills (`--a-color-border-soft`, `--a-color-disabled-border`).
- **Standard Border (`#cbd5e1`)**: Default control borders and input underlines (`--a-color-border`).

### Accent & Interactive
- **Clear Blue (`#2563eb`)**: Sole global primary action color for create, submit, publish, confirm, and focus outlines (`--a-color-primary`). Keep blue strictly scoped to actions and focus states — never flood large page backgrounds with it.
- **Clear Blue Hover (`#1d4ed8`)**: Hover state for primary buttons and active links (`--a-color-primary-hover`).
- **Clear Blue Pressed (`#1e40af`)**: Active/pressed state for primary buttons (`--a-color-primary-pressed`).
- **Primary Contrast (`#ffffff`)**: Text and icon color on Clear Blue fills (`--a-color-primary-contrast`).
- **Blog Forest (`#166534`)**: Reserved editorial accent token (`--a-color-blog`).

### Typography & Text Hierarchy
- **Deep Slate Ink (`#0f172a`)**: Primary body text, headings, and active controls (`--a-color-fg`, `--a-color-text`).
- **Slate Body Secondary (`#334155`)**: Secondary copy and the double-notch frame marks (`--a-color-text-secondary`).
- **Muted Slate (`#5a6779`)**: Metadata, captions, timestamps, and hints (`--a-color-muted`, WCAG AA adjusted from `#64748b` to clear `4.5:1` even on `#f1f5f9`).
- **Muted Soft (`#475569`)**: List item meta rows and footer statistics (`--a-color-muted-soft`).
- **Disabled Slate (`#94a3b8`)**: Disabled control text (`--a-color-disabled-fg`).

### Functional States
- **Postman Teal (`#0b8177`)**: Success status dots, unread/active stream indicators, and music playback/volume progress (`--a-color-success`, WCAG AA adjusted from `#0d9488`).
- **Signal Orange (`#c74b0a`)**: Warnings, pending items, and recoverable errors (`--a-color-warning`, WCAG AA adjusted from `#ea580c`).
- **Alert Red (`#dc2626`)**: Destructive actions (delete, reject) and validation errors (`--a-color-danger`), paired with **Danger Border (`#fecaca`)** on white backgrounds (`--a-color-danger-bg`). Hover darkens to `#b91c1c`.
- **Subtle Backdrop (`rgba(15, 23, 42, 0.04)` – `0.08`)**: Soft overlay scrim for modals; sheet backdrops may remain pointer-capturing and visually transparent (`--a-color-overlay-soft`).

## 3. Typography Rules

- **Primary Sans Stack**: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "WenQuanYi Micro Hei", sans-serif` (`--a-font-sans`).
- **Monospace Stack**: Defined on `--a-font-mono` (`"SFMono-Regular", Consolas, "Liberation Mono", monospace`), but `design-system-contract.spec.ts` forbids referencing `var(--a-font-mono)` directly in app components. Keep all app UI labels in `--a-font-sans`.
- **Restrained Weight Ceiling**: Heading and emphasis tokens cap at **`500`** (`--a-font-weight-strong: 500`, `--a-font-weight-black: 500`). Do not use `700`–`950` weights for page titles, section headers, or card titles.
- **Scale & Line Height**:
  - Extra-large display (`.a-title-xl`): `48px` (`3rem`), weight `500`, line-height `1.0`.
  - Large display (`.a-title-lg`): `40px` (`2.5rem`), weight `500`, line-height `1.0`.
  - Page title (`.a-title`): `32px` (`2rem`), weight `500`, line-height `1.05`.
  - Small title / subtitle (`.a-title-sm`, `.a-subtitle`): `24px` (`1.5rem`), weight `500`.
  - Large text (`--a-text-lg`): `18px` (`1.125rem`).
  - Body (`--a-text-md`): `16px` (`1rem`), comfortable reading line-height `1.5`–`1.6`.
  - Secondary / compact UI (`--a-text-sm`): `14px` (`0.875rem`).
  - Labels & kickers (`--a-text-xs`): `12px` (`0.75rem`), weight `500`, uppercase where appropriate.
- **Tracking**: Global `letter-spacing: 0 !important` is enforced across `src/style.css` by `ui-guidelines.spec.ts`. Do not rely on positive letter spacing for kickers or headings.

## 4. Component Stylings

All foundational controls share **`4px` border radius** (`--a-radius-base/control/card/modal: 4px`) and **`box-shadow: none`** across resting, hover, pressed, dropdown, and modal states.

- **Buttons (`PButton`)**:
  - Heights: `sm` `36px` (`2.25rem`, `0 12px` padding, `12px` text), `md` `40px` (`2.5rem`, `0 16px` padding, `13px` text), `lg` `44px` (`2.75rem`, `0 20px` padding, `15px` text).
  - Weight `500`, `4px` radius, `0.15s` color transition, `1px` max pressed shift where used.
  - Variants: **Primary** (`#2563eb` fill, `#ffffff` text), **Secondary** (`#f1f5f9` fill, `#0f172a` text, transparent border, hover `#e2e8f0`), **Ghost** (transparent, hover `#f8fafc`), **Danger** (`#ffffff` fill, `#dc2626` text, `1px solid #fecaca`). Disabled reduces opacity to `0.5`.
  - One Primary button per independent action group; "Cancel" is always Secondary/Ghost, never Danger.
- **Inputs, Selects & Textareas (`PInput`, `PSelect`, `PTextarea`)**:
  - Enforced contract uses clean boxed controls: `1px solid #e2e8f0` (`--a-color-border-soft`), `4px` radius, `#ffffff` fill, `44px` min-height on `PInput`, and Clear Blue focus outline (`2px` soft tint). Do not use ruled background lines or `background-image` guidelines on `PTextarea` (`design-system-contract.spec.ts` forbids them).
  - Date inputs must enforce a strict sequential `YYYY/MM/DD` layout.
  - Error states switch border to `#dc2626` with concise remediation text below.
- **Content Cards & Stream Rows (`PContentCard`)**:
  - Default cards use `#ffffff` fill, `1px solid #e2e8f0`, `4px` radius, `20px` (`1.25rem`) padding, hover shifts to `#f1f5f9` and `#cbd5e1` border.
  - Content-stream rows strip box borders, relying on `1px solid #e2e8f0` top/bottom hairlines, `14px × 2px` left status tick (`#0b8177` unread), expanding to a full-height `2.5px` `#0f172a` indicator on hover/focus without shifting layout.
  - Secondary actions (e.g., watch later) reveal on hover/focus on desktop and stay visible on touch devices; statistics (views, duration) always remain visible.
- **Segmented Control (`PSegmentedControl`)**: `#f1f5f9` track containing `#ffffff` active tab with `4px` radius and no shadow. Do not rely on color alone for active state.
- **Badges & Toasts (`PBadge`, `PToast`)**: Avoid pill backgrounds for status badges; pair a **`6px` circular status dot** (`#0b8177` success, `#c74b0a` warning, `#dc2626` danger) with explicit text. Toasts are flat `#ffffff` cards with `1px solid #e2e8f0`, `4px` radius, and zero shadow.
- **Avatars & Floating Controls (`PAvatar`, `PClip`, `PDiscussionFAB`)**: `4px` square-rounded corners (never circular avatars or circular FABs), `object-fit: cover`, flat `1px solid #e2e8f0` borders. Only radios and `6px` status dots are circular.
- **Sheets, Drawers & Modals (`PSheet`, `PModal`, `PConfirm`)**:
  - Strictly **solid `#ffffff` background** — no backdrop blur or translucent color-mixing on sheet panels.
  - `1px solid #e2e8f0` boundary, `4px` radius, zero shadow.
  - Desktop right `PSheet` uses exactly two widths: **`full`** (covers the entire content area to the right of the visible sidebar) or **`partial`** (`42rem` / `672px`, `--a-comment-sheet-width`, for comments, related items, and secondary info). Sheets stack dynamically with clickable rail edges; pressing `Esc` or clicking the rail/outer blank padding closes only the top layer.
- **Icons & Copy**:
  - Use **Lucide** stroke icons only (no emoji or ad hoc custom icons). Familiar icons (`close`, `back`) may stand alone with tooltip + `aria-label`; unfamiliar actions pair icon + label.
  - User-facing copy stays concise, action-first, and jargon-free (no developer terms, internal statuses, or atmospheric taglines).
- **Double-Notch App Frame**:
  - Topbar center horizontal notch: `20px × 1px`, `#334155`, centered at bottom of the `56px` Topbar.
  - Sidebar boundary vertical notch: `1px × 16px`, `#334155`, vertically centered at the desktop Sidebar–content split (`12rem` / `192px` expanded, `4.5rem` / `72px` collapsed). Hidden on mobile so no notch floats detached.
- **Domain Highlights**:
  - **Music Player**: Persistent bar outside sheet stacking (`68px` desktop, `108px` tablet `768–1024px`, `64px` mobile), `#0b8177` playback/volume fill, compact metadata kickers in monospace.
  - **Timeline Boards**: Vertical central spine (`时间轴`) as default reading/organizing flow (`单列` and `左右对照` split modes), inline era bands, elapsed gap pills, relation jump chips, and bottom quick-add input; toolbar keeps primary `时间轴 | 表格 | 脉络图` + `更多` (`对齐泳道 | 矩阵 | 网格`).

## 5. Layout Principles

- **Two-Region Desktop Shell**: Left Sidebar (`12rem` / `192px`, collapsed `4.5rem` / `72px`) + Right Content Area filling remaining width without full-page vertical/horizontal divider lines.
- **Inner Content Frame**: Max width `80rem` (`1280px`, `.a-page-xl`), with `72rem` (`.a-page`), `48rem` (`.a-page-md`), and `32rem` (`.a-page-sm`) variants; `2rem` (`32px`) horizontal padding and `2rem` top start space (`--a-page-start-space`).
- **Dual-Column Content Split (~70/30)**: Main column takes remaining space (minimum reading width `36rem` / `576px`), secondary/recommendation rail locked to `20rem` (`320px`, `--a-recommendation-width`), gap `2rem` (`32px`, `--a-content-column-gap`). Drops to single column before squeezing main content below `36rem`.
- **Spacing Scale**: `4px` base (`--a-space-1: 4px`, `--a-space-2: 8px`, `--a-space-3: 12px`, `--a-space-4: 16px`, `--a-space-5: 24px`, `--a-space-6: 32px`).
- **Topbar & Player Clearance**: Topbar `56px`; bottom reserved offset sums active persistent player + mobile bottom nav + footer heights.
- **Canonical Overlay Z-Index Scale**: Dropdown `40`, Popover `45`, Navigation `100`, Normal sheet backdrop/panel `300/310`, Global overlay `480`, Normal modal backdrop/panel `500/510`, Player lyrics/queue/bar `700/710/720`, Above-player sheet `730/740`, Above-player modal `750/760`, Lightbox `800`, Toast `900`, Global menu & search `950`.
- **Motion & Accessibility**: `140ms` micro, `220ms` state, `360ms/260ms` overlay enter/exit (`cubic-bezier(0.16, 1, 0.3, 1)` enter, `cubic-bezier(0.4, 0, 1, 1)` exit). Visible `2px solid #2563eb` `:focus-visible` outline (`2px` offset) everywhere. `prefers-reduced-motion: reduce` is enforced in dedicated motion styles (`apps/mobile/mobileRouteMotion.css` and boot shell `index.html`) rather than `src/style.css` (`design-system-contract.spec.ts` + `global-motion-preference.spec.ts`). All color combinations meet WCAG AA contrast (`#047857` / `#b45309` for auxiliary timeline badges).

## 6. Design System Notes for Stitch Generation

- **Atmosphere keywords**: Pure-white editorial minimal, double-notch frame, flat paper-clean surfaces, zero shadows, cool slate hairlines, restrained weight `500`, `4px` crisp corners, Clear Blue focal actions, Lucide line icons, quiet reading-first density.
- **Canonical color references**: Pure White `#ffffff`, Soft Cool Wash `#f8fafc`, Muted Cool Surface `#f1f5f9`, Soft Hairline `#e2e8f0`, Standard Border `#cbd5e1`, Deep Slate Ink `#0f172a`, Slate Secondary `#334155`, Muted Slate `#5a6779`, Clear Blue `#2563eb`, Postman Teal `#0b8177`, Signal Orange `#c74b0a`, Alert Red `#dc2626`.
- **Anti-patterns to avoid**: Drop shadows, glassmorphism/blurred drawers, thick `2px` black borders, pill-shaped buttons or avatars, bold `700–950` headings, full-height dividing rules between sidebar and content, colorful background washes, decorative emojis, or verbose explanatory subtitles.
- **Prompt starters for future screens**:
  - *"Design a desktop workspace view inside the Atoman Pure-White Double-Notch shell: `192px` left sidebar, `56px` topbar with a centered `20×1px` `#334155` notch, `1×16px` vertical notch at the sidebar split, pure `#ffffff` background, no shadows, `4px` radius controls, weight `500` headings in `#0f172a`, single `#2563eb` primary action, and a `320px` right rail separated by `32px` whitespace."*
  - *"Design a stacked `672px` right-side detail drawer (`PSheet` partial) on a solid `#ffffff` surface with a `1px solid #e2e8f0` left edge, zero backdrop blur, `4px` square avatars, `6px` status dots paired with concise Chinese text labels, and a persistent `68px` flat bottom music player bar with `#0b8177` progress."*
  - *"Design a compact vertical timeline reading view on pure `#ffffff`: centered `2px` `#e2e8f0` spine, segmented control `时间轴 | 表格 | 脉络图` plus `更多` select on `#f1f5f9` track, inline era band headers, elapsed time gap labels, flat `4px` event cards with subtle `#cbd5e1` borders, and Lucide icons only."*
