# Design System Reset

**Status:** Phase 0 specification — revised after review; implementation starts in Phase 2 after approval.
**Direction:** Swiss editorial + modern creative software + quiet premium.
**Identity rule:** shadcn is implementation mechanics only; Referenzo tokens own the visual identity.
**Related:** [`phase-0-audit.md`](./phase-0-audit.md) · [`architecture.md`](./architecture.md) · [`routing.md`](./routing.md)

## 1. Design intent

Referenzo should read as an authored workspace tool, not a themed component demo.

- **Swiss editorial:** disciplined grid, strong left alignment, clear typographic hierarchy, hairline rules, generous whitespace, metadata set in small mono capitals. Asymmetry and scale create rhythm instead of decorative cards.
- **Modern creative software:** compact, precise controls around the canvas; clear iconography; stable layout; panels feel engineered and predictable.
- **Quiet premium:** restrained grayscale surfaces, no neon glow, no gradient decoration, no glass everywhere, no rounded-everything. Depth comes from surface steps, 1px borders, and a small number of soft floating shadows.
- **Canvas first:** the design system must stay out of the canvas's way. Floating chrome is minimal, controls are discoverable, and nothing intercepts canvas pan/zoom.

The previous blue-on-slate, mica/glass, pill-slider, Mira/Lyra density look is replaced entirely.

## 2. Token architecture

Five stylesheet roles, each with one responsibility:

| File | Owns | Must not contain |
| --- | --- | --- |
| `src/styles/tokens.css` | Primitive scales: raw palette, spacing, control sizes, type sizes, fixed radii, durations/easings, z-index, blur | Theme-specific semantic aliases, component selectors |
| `src/styles/themes.css` | Light/dark semantic aliases (`--rfz-surface-*`, `--rfz-fg-*`, `--rfz-border-*`, `--rfz-action-*`, status, focus, shadow) under `[data-theme="dark"]` / `[data-theme="light"]` | Raw one-off component colors |
| `src/styles/foundations.css` | Reset/base elements, typography defaults, selection, focus-visible base, scrollbar treatment, utility primitives that cannot be expressed by tokens | Feature-specific CSS, density blocks |
| `src/styles/motion.css` | Keyframes (including preserved `aa-*` avatar animations), reduced-motion overrides, shared enter/exit classes | Layout/geometry tokens |
| `src/styles/global.css` | Tailwind 4 import and layer composition; imports the four files above | Feature overrides |

Rules:

- Components consume **semantic tokens only**. No `slate-*`, `blue-*`, or hex values in feature components.
- No component defines a new radius or shadow literal. Allowed radius values come from the two fixed geometry tokens below.
- Tailwind utility usage is fine, but arbitrary color values and arbitrary `rounded-[...]` are not.
- Existing `--rfz-*` naming can be retained for continuity. Files must not reference `mira`, `lyra`, `density`, `data-density`, or `data-shadcn-style`.

## 3. Color: restrained grayscale semantic system

Proposed starting values (to be checked for WCAG AA contrast in Phase 2, not treated as immutable):

| Semantic role | Light | Dark |
| --- | --- | --- |
| `--rfz-surface-app` | `#F3F3F1` | `#0B0B0C` |
| `--rfz-surface-workspace` | `#EBEBE8` | `#111112` |
| `--rfz-surface-primary` | `#FAFAF8` | `#171718` |
| `--rfz-surface-secondary` | `#F0F0ED` | `#1E1E20` |
| `--rfz-surface-elevated` | `#FFFFFF` | `#242426` |
| `--rfz-surface-floating` | `rgba(255, 255, 255, 0.86)` | `rgba(23, 23, 24, 0.86)` |
| `--rfz-surface-overlay` | `#FFFFFF` | `#1B1B1D` |
| `--rfz-fg` | `#141414` | `#F4F4F1` |
| `--rfz-fg-secondary` | `#333333` | `#D4D4CF` |
| `--rfz-fg-muted` | `#595956` | `#A5A5A0` |
| `--rfz-fg-subtle` | `#73736F` | `#858580` |
| `--rfz-border` | `rgba(20, 20, 20, 0.16)` | `rgba(255, 255, 255, 0.14)` |
| `--rfz-border-strong` | `rgba(20, 20, 20, 0.30)` | `rgba(255, 255, 255, 0.28)` |
| `--rfz-primary` (solid action) | `#161616` | `#F1F1EE` |
| `--rfz-primary-hover` | `#2B2B2B` | `#FFFFFF` |
| `--rfz-primary-fg` | `#FAFAF8` | `#111112` |
| `--rfz-selection` | `rgba(20, 20, 20, 0.10)` | `rgba(244, 244, 241, 0.12)` |
| `--rfz-focus-ring` | `#1D4ED8` | `#8AB4FF` |

Status colors are functional only, never decorative:

| Status | Light foreground | Dark foreground | Usage |
| --- | --- | --- | --- |
| Success | `#16794A` | `#57C98A` | connected/verified/saved |
| Warning | `#9A6200` | `#E3AC4B` | expiry soon/pending |
| Danger | `#B42318` | `#F2786E` | destructive/error/failed |
| Info | `#1D5F9F` | `#7EB7F2` | neutral operational notices |

Each status gets a low-alpha subtle background token. Status must always be paired with text/icon, never color alone. Text contrast target: 4.5:1 normal text, 3:1 large text/UI boundaries; focus ring target ≥ 3:1 against both adjacent surfaces. Final contrast audit is a Phase 2/7 gate.

## 4. Geometry: one fixed system, zero-radius standard

No density modes. Spacing and control sizes are fixed for all users at all times.

### Radius contract

| Element | Radius |
| --- | --- |
| Standard cards, panels, frames, dialogs, popovers, menus, inputs, selects, buttons, tabs, badges, tables, node frames, inspector panel, banners, toasts | **`0px`** |
| Floating profile trigger/control and its circular avatar | **`9999px` (full)** |
| Floating dock shell (left/bottom) and selected/active item highlight inside a floating dock | **`9999px` (full)** |
| Avatars/status dots as circles where already circular | **`9999px`** |
| Everything else | **`0px`** |

Rules:

- Only two radius tokens are exposed: `--rfz-radius-none: 0px` and `--rfz-radius-full: 9999px`. Intermediate radius tokens are removed.
- "Floating dock" means the canvas floating chrome containers. Standard page cards that happen to have a shadow are still zero-radius.
- A pull request adding `rounded-md`, `rounded-lg`, or an arbitrary radius must be rejected unless it is one of the listed exceptions.
- The old "big pill slider" language is removed. If a slider primitive is still needed, it is restyled as a square/zero-radius control; otherwise it is deleted from `components/ui` after checking usage and stories.

### Spacing, sizing, layout

- 4px base spacing scale (`space-1/2/3/4/5/6/8/12`) unchanged where useful; avoid ad-hoc margins to simulate density.
- Control sizes: `--rfz-control-sm: 32px`, `--rfz-control-md: 36px`, `--rfz-control-lg: 44px`. Primary form controls and touch surfaces use the 44px size on coarse pointers; invisible hit area must meet 44×44px on touch.
- Content widths: narrow `44rem` (forms, auth, focused reading), standard `72rem` (account, agents, observatory), wide `84rem` (workspace/context-space listings). All centered. The canvas has no max-width shell and fills the viewport.
- Borders are 1px hairlines. Rows/tables use horizontal rules rather than nested boxes.
- Breakpoints verified at 360, 768, 1280, and 1600px widths.

## 5. Typography: clamped editorial hierarchy

No new font network dependency is introduced in Phase 2. Keep the local grotesk stack (`"Inter", "Segoe UI", -apple-system, ...`) and mono stack (`"JetBrains Mono", "Cascadia Code", ui-monospace, ...`), both already declared. If a licensed display face is desired later, it is a separate approved decision with its own loading/performance plan.

| Token | Scale | Use |
| --- | --- | --- |
| `--rfz-type-display` | `clamp(2.5rem, 5.5vw, 4.75rem)` / line 0.96 / tracking -0.04em | Public/editorial hero only (Phase 8); not dashboard pages |
| `--rfz-type-page-title` | `clamp(1.75rem, 1.2rem + 1.8vw, 2.75rem)` / line 1.05 / tracking -0.03em | Page titles |
| `--rfz-type-section` | `clamp(1.125rem, 1rem + 0.6vw, 1.375rem)` / line 1.2 | Section headings |
| `--rfz-type-body` | `clamp(0.9375rem, 0.9rem + 0.15vw, 1rem)` / line 1.55 | Body copy, forms |
| `--rfz-type-small` | `0.8125rem` / line 1.45 | Helper text, captions |
| `--rfz-type-meta` | `0.6875rem–0.75rem`, mono, uppercase, tracking `0.08em` | Kickers, labels, status metadata |

Rules:

- Measure capped near `65ch` for prose. Numbers/IDs use tabular figures.
- Weight contrast is restrained: 400 body, 500/600 headings and controls; avoid faux-bold everywhere.
- Titles break naturally on small screens; no fixed-height title containers that clip fluid text.
- Form labels remain visible (not placeholder-only). Error text sits below the field with stable space to avoid layout shift.

## 6. Surface depth and materials

Depth comes from an intentional surface ladder:

```text
app → workspace → primary → secondary → elevated → floating → overlay
```

- Standard cards sit on `surface-primary` with a 1px border and no shadow (or at most a one-pixel inset/outer separation). Avoid stacking cards inside bordered cards when spacing and rules suffice.
- Shadows are reserved for floating chrome, popovers, menus, dialogs, and the canvas inspector. Proposed tokens: `--rfz-shadow-float` (low opacity, large blur, hairline ring via border), `--rfz-shadow-popover`, `--rfz-shadow-dialog`.
- No gradients, glow, mica texture, or blurred workspace backgrounds. The previous `rfz-mica-*` helpers are removed.
- Transparency preference: when enabled, only floating docks, popovers, menus, and overlays use `backdrop-filter: blur(18px)` over the `surface-floating` alpha value. Standard surfaces remain opaque. Without `@supports (backdrop-filter: blur(1px))` or with transparency off, the floating surface uses an opaque token. Canvas performance must be tested with blur enabled; if blur harms pan/zoom frame rate, canvas chrome uses the opaque variant.
- Scrollbars are thin neutral indicators; no custom scrollbar shapes/rounded caps beyond simple token color.

## 7. Motion system

| Token | Value | Use |
| --- | --- | --- |
| `--rfz-duration-fast` | `120ms` | Hover/press/focus feedback |
| `--rfz-duration-base` | `180ms` | Menus/popovers/toggles |
| `--rfz-duration-slow` | `240ms` | Panel/inspector enter/exit, route-level fades |
| `--rfz-duration-editorial` | `320ms` | Public/editorial reveals only |
| `--rfz-ease-standard` | `cubic-bezier(0.22, 1, 0.36, 1)` | Enter/move |
| `--rfz-ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Exit |

Rules:

- UI motion is opacity/transform only where possible; never animate layout properties in a loop.
- GSAP and Lenis are used only on approved non-canvas surfaces (editorial/public pages and optional long readable pages). They are never mounted on the canvas layout.
- No magnetic sliders, auto-playing decorative marquees, scroll-jacking, or animated page transitions that delay interaction.
- Canvas pan/zoom is user-controlled and immediate; animated fit-view is short and skipped under reduced motion.
- Reduced-motion contract: `reducedMotion` store preference OR `prefers-reduced-motion: reduce` removes non-essential animation/transition durations, disables Lenis, disables avatar animations (`aa-*`), and skips GSAP timelines. Content must never depend on animation completion to become visible or usable.
- Avatar keyframes (`aa-blink`, `aa-antenna`, `aa-mouth`, `aa-ring-spin`, `aa-orbit`, `aa-trace`) move from `index.css` to `motion.css` unchanged in behavior, still disabled under reduced motion.

## 8. Component standards

- **shadcn is implementation mechanics only.** shadcn/Radix supplies accessible primitives, composition, and state mechanics; Referenzo tokens and stylesheets own every visual decision (color, radius, spacing, typography, depth, motion). Never let a shadcn preset, theme, or generated class set define the look. Do not copy preset visual tokens into components.
- `components.json` currently sets `"style": "base-mira"` with slate base. That conflicts with density removal. In Phase 2, update `components.json` to a non-density shadcn style/base (neutral grayscale base) supported by the installed shadcn version, regenerate/review primitives, and override radius to `0`. Do not blindly regenerate and accept rounded defaults.
- Preserve accessible Radix/shadcn mechanics and public prop APIs where practical; restyle tokens/classes rather than rewriting behavior.
- Standard state matrix for interactive controls: default, hover, active/pressed, focus-visible, disabled, selected/current, invalid. Destructive and loading states where relevant.
- Focus-visible is always visible: 2px `--rfz-focus-ring` outline with 2px offset (or equivalent ring) on both light/dark surfaces. Never `outline: none` without replacement.
- Buttons: primary is the solid inverse grayscale action; secondary is bordered surface; ghost is text/icon only; destructive uses danger role. All zero-radius except inside floating docks (pill highlight) and the profile control.
- Icon buttons require accessible names and 44px touch hit area on coarse pointers. Icons use Lucide at 16/18/20px, stroke consistent.
- Dialogs/popovers/menus use `surface-overlay`, 1px border, zero radius, `--rfz-shadow-dialog`, and focus trapping/restoration from the primitive.
- Toasts/notifications are not yet an installed dependency; do not add a toast library unless required. Use inline status/error regions first.
- MCP avatar/profile/status components keep their behavior and stories, with colors adapted to semantics and no new radius exceptions beyond circular avatars/status dots.

## 9. Density removal contract (complete)

Phase 2 is complete only when all of the following are gone from source, styles, stories, and persistence:

| Area | Required end state |
| --- | --- |
| `src/store/useAppearanceStore.ts` | Only `theme`, `transparency`, `reducedMotion`; no `DensityMode`, `density`, `setDensity`, `normalizeDensity`, legacy values, density merge logic, `data-density`, or `data-shadcn-style` |
| Persistence | Versioned storage key (e.g., `referenzo-appearance-v2`) with only supported fields. Old key/value is not migrated into any density field; remove the legacy key during bootstrap if present. No hidden compatibility shim |
| `src/features/settings/AppearanceSettingsPanel.tsx` | No Layout Density section, imports, icons, or copy; appearance controls only |
| `src/styles/tokens.css` / `themes.css` | No `[data-density]`, `[data-shadcn-style]`, Mira/Lyra values, panel/control/row/slider overrides tied to density |
| `src/index.css` → split files | No density-driven selectors, mica helpers, pill-slider/step-snap CSS |
| `.storybook/preview.tsx` and stories | `apps/frontend/.storybook/` was deleted in commit `4cad10c`. If Storybook is recreated in Phase 1/2, omit all density globals, decorators, types, toolbars, and docs |
| `src/features/style-guide/**` | Removed after Storybook coverage exists |
| `components.json` | No `base-mira` style; no density assumption |
| Tests/docs | No density fixtures; appearance store tests assert stripped/migrated store shape and DOM attributes |

Verification greps (case-insensitive, excluding `docs/` and historical docs): `data-density`, `data-shadcn-style`, `setDensity`, `DensityMode`, `base-mira`, `\bmira\b`, `\blyra\b` must return no source/story hits under `apps/frontend/src` and `.storybook`.

## 10. Storybook and design QA

- Note: `apps/frontend/.storybook/` does **not** currently exist (deleted in commit `4cad10c`). If Storybook is retained/recreated, configure `preview.tsx` without density globals/decorator.
- Provide a preview decorator that applies `data-theme` in light and dark, `data-transparency`, and `data-reduced-motion`, plus a QueryClient (and Router decorator only where stories need links/navigation).
- Story categories: foundations (color/type surfaces), every retained primitive, shared states (empty/error/loading), floating dock/inspector chrome, MCP avatar identity components.
- Visual checks at 360/768/1280/1600 widths in light and dark; reduced-motion story state; keyboard focus screenshot/check for primitives.
- Storybook build and Vitest browser project remain working. Test Storybook 11 with the current TypeScript 7 setup first and record the actual result; consider side-by-side TS 6 packages only if a measured failure blocks Storybook, with explicit approval. No speculative TS 6 install.

## 11. Phase 2 implementation order

1. Freeze/record baseline lint/type/test results; test and record Storybook 11 + TS 7 behavior first.
2. Create new token/theme/foundation/motion/global stylesheets and switch imports; leave old tokens until references migrate, then delete.
3. Rewrite appearance store (remove density; new persisted key) + update tests and bootstrap.
4. Rewrite appearance settings UI without density; remove `.storybook` density contract.
5. Update `components.json`; regenerate/rewrite primitives to zero-radius tokens; remove custom slider/mica CSS.
6. Rewrite hardcoded slate colors and old `.rfz-panel`/mica usages in surviving components; remove style guide.
7. Add/refresh stories and visual checks; run grep gate, `tsc -b`, `vp lint`, Vitest unit + Storybook/browser checks, Storybook build. Any TS 6 side-by-side decision requires measured failure + approval and must keep `tsc -b` clean.
8. Report actual results and remaining warnings before Phase 3.
