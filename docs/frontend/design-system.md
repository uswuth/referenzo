# Referenzo Design System — Material 3 Expressive

**Status:** Active — M3 Expressive is the single design language for both the marketing site (`apps/frontend/src/site/`) and the app shell (`apps/frontend/src/features/`).
**Authoritative tokens:** [`apps/frontend/src/styles/m3/m3-expressive-tokens.css`](../../apps/frontend/src/styles/m3/m3-expressive-tokens.css)
**App token bridge:** [`apps/frontend/src/styles/tokens.css`](../../apps/frontend/src/styles/tokens.css)
**Shared primitives:** [`apps/frontend/src/styles/m3/m3-shared.css`](../../apps/frontend/src/styles/m3/m3-shared.css)
**Design direction:** [`DESIGN.md`](../../DESIGN.md)

## 1. Architecture & stylesheets

| File | Responsibility |
| --- | --- |
| `apps/frontend/src/styles/m3/m3-expressive-tokens.css` | Authoritative `--md-ref-*` & `--md-sys-*` tokens: color schemes (light/dark), dynamic seeds (`violet`, `terracotta`, `cobalt`, `emerald`), status roles, typescale + emphasized weights, shapes, 8dp spacing, state layers, dual-spring motion, elevation levels, reduced-motion overrides |
| `apps/frontend/src/styles/tokens.css` | Bridges legacy `--rfz-*` variables used by the app shell directly onto `--md-sys-*` so one token system governs the entire app |
| `apps/frontend/src/styles/m3/m3-shared.css` | Shared M3 Expressive CSS primitives (`.m3-root`, `.m3-state-layer`, `.m3-magnetic-btn`, `.m3-btn-group`, `.m3-odometer`, `.m3-slider`, `.m3-wavy-rail`, `.m3-switcher`) |
| `apps/frontend/src/styles/site/*.css` | Marketing site layout and section styles — strictly `--md-sys-*` tokens, zero hardcoded hex colors |
| `apps/frontend/src/index.css` | Imports Tailwind CSS v4, Lenis CSS, `m3-expressive-tokens.css`, then `tokens.css` |

## 2. Token contract

### Themes & dynamic seeds

Both theme attributes activate the same M3 Expressive schemes so the marketing site and app shell stay synchronized:

- Light mode: `:root`, `[data-m3-theme="light"]`, `[data-theme="light"]`
- Dark mode: `[data-m3-theme="dark"]`, `[data-theme="dark"]`
- Dynamic seed presets:
  - Default: **Violet** (`#6750a4` light / `#d0bcff` dark)
  - `[data-m3-seed="terracotta"]` (`#a63d28` light / `#ffb4a3` dark)
  - `[data-m3-seed="cobalt"]` (`#2756a8` light / `#aec6ff` dark)
  - `[data-m3-seed="emerald"]` (`#146c43` light / `#86d8a7` dark)

Every seed preset now defines complete tonal surfaces (`surface-dim`, `surface-bright`, `surface-container-lowest..highest`) and `inverse-surface`, `inverse-on-surface`, `inverse-primary`.

### Extended status tokens

All functional statuses are defined for both light and dark modes with paired `on-*` and `*-container` / `on-*-container` tokens:

- `--md-sys-color-error*`
- `--md-sys-color-success*`
- `--md-sys-color-warning*`
- `--md-sys-color-info*`

### Shape tokens

| Token | Value | Typical use |
| --- | --- | --- |
| `--md-sys-shape-corner-none` | `0px` | Reset / flush edges |
| `--md-sys-shape-corner-extra-small` | `4px` | Chips, snackbars |
| `--md-sys-shape-corner-small` | `8px` | Text fields, menus, inner group items |
| `--md-sys-shape-corner-medium` | `12px` | Cards, popovers |
| `--md-sys-shape-corner-large` | `16px` | Panels, drawers, FABs |
| `--md-sys-shape-corner-large-increased` | `20px` | Expressive cards |
| `--md-sys-shape-corner-extra-large` | `28px` | Dialogs, bottom sheets |
| `--md-sys-shape-corner-extra-large-increased` | `32px` | Expressive feature containers |
| `--md-sys-shape-corner-extra-extra-large` | `48px` | Hero sections/media frames |
| `--md-sys-shape-corner-full` | `9999px` | Buttons, pills, badges, switches, avatars, floating nav |

### Elevation tokens

- `--md-sys-elevation-level-0` (`none`)
- `--md-sys-elevation-level-1` → `--md-sys-elevation-level-5`
- `--md-sys-elevation-floating` (floating pill nav / FABs / switcher)

### Motion tokens

- Spatial springs: `--md-sys-spring-spatial`, `--md-sys-spring-spatial-fast`, `--md-sys-spring-spatial-slow`
- Radius deceleration (no clamp overshoot): `--md-sys-ease-shape`
- Effects spring (zero bounce): `--md-sys-spring-effects`
- Exit easing: `--md-sys-ease-exit`
- Durations: `short` (`180ms`), `medium` (`360ms`), `spatial` (`480ms`), `long` (`540ms`)
- Reduced motion collapses durations under both `@media (prefers-reduced-motion: reduce)` and `[data-reduced-motion="true"]`.

## 3. Code & Type-Check Audit (2026-12-30)

### Automated checks

| Check | Result | Notes |
| --- | --- | --- |
| TypeScript (`pnpm exec tsc -b --noEmit`) | **Pass** (0 errors) | Clean across `apps/frontend` |
| Lint (`pnpm run lint`) | **Pass** (0 errors, 14 warnings) | Pre-existing React Compiler/hooks warnings listed below |
| Unit tests (`pnpm exec vitest run --project unit`) | **Pass** (12/12 files, 88/88 tests) | All passing |
| Hardcoded hex audit (`src/styles/site/`, `src/site/**/*.css`, `m3-shared.css`) | **Pass** (0 hits) | Strict `--md-sys-*` compliance in landing page CSS |

### Issues fixed in this pass

1. **Unified token source:** `index.css` now imports `m3-expressive-tokens.css` before `tokens.css`, and `tokens.css` bridges all `--rfz-*` variables onto `--md-sys-*` instead of hardcoding the legacy blue-on-slate palette.
2. **Duplicate `--rfz-radius-*` bug fixed:** `tokens.css` previously defined `--rfz-radius-sm/md/lg/dialog/popover` twice, silently overwriting the first block. Consolidated into a single block mapped to `--md-sys-shape-corner-*`.
3. **Completed M3 Expressive token set:** Added `--md-sys-color-success*`, `--md-sys-color-warning*`, `--md-sys-color-info*`, `--md-sys-color-focus-ring`, complete typescale line-height/tracking + emphasized weights, elevation levels `0–5`, state layer opacities, `inverse-*` / `surface-dim` / `surface-bright` on all dynamic seed presets, and `[data-reduced-motion="true"]` support.
4. **Cross-surface theme compatibility:** Added `[data-theme="light"]` and `[data-theme="dark"]` selectors to `m3-expressive-tokens.css` alongside `[data-m3-theme]`.

### Remaining follow-ups (tracked for next pass)

- **Hardcoded Tailwind palette colors in app panels:**
  - `apps/frontend/src/features/OverviewPanel.tsx` (17 `slate`/`blue`/`gray`/`zinc` utility hits)
  - `apps/frontend/src/features/InspectorPanel.tsx` (6 hits)
- **Legacy `rfz-mica-*` helper usage** (still backed by translucent M3 tonal surface tokens via `tokens.css`):
  - `App.tsx`, `index.css`, `dialog.tsx`, `popover.tsx`, `select.tsx`, `command.tsx`, `dropdown-menu.tsx`, `tooltip.tsx`, `StyleGuide*.tsx`
- **Hardcoded hex colors in brand TSX files** (expected fallbacks for SVG/favicon rendering):
  - `dynamicFavicon.ts`, `ExpressiveWordmarks.tsx`, `ReferenzoLogo.tsx`, `WarmWordmark.tsx`
- **Sync `SiteShell` theme state with `useAppearanceStore`:** Currently `SiteShell.tsx` keeps a local `useState<M3ThemeMode>("light")` disconnected from the app store; unify them and optionally expose `m3Seed` (`violet` / `terracotta` / `cobalt` / `emerald`) in `AppearanceSettingsPanel.tsx`.
- **Update `apps/frontend/components.json`:** Still lists `"style": "base-mira"` and `"baseColor": "slate"`.
- **Lint warnings to clean up (14 warnings, 0 errors):**
  - `react(refs)` in `src/hooks/useDebouncedValue.ts` and `src/features/observatory/useObservatoryStream.ts`
  - `react(set-state-in-effect)` in `src/features/observatory/useObservatoryStream.ts`
  - `react-hooks(exhaustive-deps)` in `src/features/observatory/ObservatoryPage.tsx` and `ObservatoryConnectionSection.tsx`
  - `react(only-export-components)` in `ExpressiveWordmarks.tsx`, `SiteShell.tsx`, `M3Shapes.tsx`
  - `react(incompatible-library)` in `src/features/profiles/ProfilePage.tsx`
  - `typescript(no-floating-promises)` in `src/components/ui/switch.stories.tsx`
