# Material 3 Expressive Component Standards

Mandatory rules for creating, modifying, or reviewing frontend UI components in `apps/frontend`.

Canonical sources:
- Machine-readable spec: [`DESIGN.md`](../../DESIGN.md)
- Canonical M3E tokens: [`apps/frontend/src/styles/m3/m3-expressive-tokens.css`](../../apps/frontend/src/styles/m3/m3-expressive-tokens.css)
- Referenzo extensions: [`apps/frontend/src/styles/m3/referenzo-tokens.css`](../../apps/frontend/src/styles/m3/referenzo-tokens.css)
- Foundations & composition CSS: [`m3-foundations.css`](../../apps/frontend/src/styles/m3/m3-foundations.css), [`m3-composition.css`](../../apps/frontend/src/styles/m3/m3-composition.css)
- Skills: `referenzo-m3-expressive` (Referenzo-specific rules) and `material-3` (official MD3/M3E spec)

## Non-Negotiable Rules

1. **Pure Material 3 Expressive (no shadcn):** Referenzo does **not** use shadcn/ui, `components.json`, or shadcn presets/rules. Build M3 Expressive components natively with CSS custom properties (`--md-sys-*` / `--rfz-*`), React 19, and Tailwind CSS 4. Headless accessibility primitives (`radix-ui`, `cmdk`) may be used strictly for keyboard/focus/ARIA behavior — never for visual styling defaults.
2. **Reuse before creating:** Check `apps/frontend/src/components/expressive/` and `apps/frontend/src/components/ui/` first. Extend or compose existing components instead of creating duplicates or parallel design systems.
3. **Tokens only:** Use canonical `--md-sys-*` tokens for everything Material 3 defines (color, typography, shape, spacing, elevation, state layers, motion). Use `--rfz-*` only for Referenzo-specific extensions (canvas grid, graph nodes/edges, inspector widths, glass surface layer). Never hardcode hex/rgb colors or raw Tailwind palette classes (`bg-slate-*`, `text-blue-*`, etc.). Support light/dark themes, all four seed presets (`violet`, `terracotta`, `cobalt`, `emerald`), translucency preference, and reduced motion.
4. **Expressive shape scale & morphing:** Match corner radius to component role — never force `0px` corners. Use semantic shape tokens (`--md-sys-shape-role-*` / `--md-sys-shape-corner-*`):
   - `full` (`9999px`): buttons, badges, pills, switches, nav indicators, toolbars, expressive text fields
   - `small` (`8px`): chips
   - `large` (`16px`): fields, expressive menus & lists, side sheets
   - `large-increased` (`20px`): cards, FABs
   - `extra-large` (`28px`): expressive cards, panels, drawers, dialogs
   - `extra-large-increased` (`32px`) / `extra-extra-large` (`48px`): sheets, hero surfaces
   - Morph corners on press/selection (e.g., pill → medium on active press, FAB `large-increased` → `medium` or `full`). Always animate `border-radius` with non-overshooting `--md-sys-ease-shape` so corners never clamp to `0px`.
5. **Tonal depth over shadows:** Communicate hierarchy using the tonal surface ladder (`surface` → `surface-container-lowest` → `low` → `default` → `high` → `highest`). Reserve shadows (`--md-sys-elevation-level-1..5`, `--md-sys-elevation-floating`) for floating chrome, FABs, menus, dialogs, and overlays. Always pair foreground/background roles (`primary` + `on-primary`, `surface-container-*` + `on-surface`). Use `outline-variant` for dividers and `outline` for interactive boundaries.
6. **Emphasized typography:** Use `--md-ref-typeface-brand`, `--md-ref-typeface-plain` (`Roboto Flex` / `Inter`), and `--md-ref-typeface-mono`. Apply emphasized weights (`800` display, `700` headline/label, `600` title, `500` body) intentionally. Use `tabular-nums` for metrics, timers, counts, and IDs. Cap long-form prose near `65ch`.
7. **Dual-spring motion & micro-interactions:** Follow the official M3 Expressive motion language:
   - **Spatial springs** (`--md-sys-spring-spatial`, `-fast`, `-slow`): position, scale, size, layout (can overshoot).
   - **Shape deceleration** (`--md-sys-ease-shape`): corner morphing (no overshoot).
   - **Effects spring** (`--md-sys-spring-effects`): color, opacity, state layers (zero bounce).
   - **Enter / exit transitions:** `--md-sys-ease-emphasized-decelerate` (`--md-sys-motion-duration-enter`: `400ms`) and `--md-sys-ease-emphasized-accelerate` (`--md-sys-motion-duration-exit`: `200ms`).
   - **Micro-interactions:** Use `--md-sys-motion-duration-micro` (`50ms`) – `--md-sys-motion-duration-short-2` (`100ms`) – `--md-sys-motion-duration-short` (`180ms`) for hover/press/focus state layers (`0.08` hover, `0.12`/`0.16` focus/pressed), subtle scale press (`active:scale-[0.96]`), and shape morph feedback.
   - **Reduced motion:** Honor both `@media (prefers-reduced-motion: reduce)` and `[data-reduced-motion="true"]`. Collapse durations and disable decorative motion while preserving clear functional state changes.
8. **No retired MD3 components or density hacks:** Do not introduce retired components (segmented button, legacy 80dp navigation bar/rail, bottom app bar, navigation drawer) or legacy UI-density modes (`density`, `mira`, `lyra`, `comfortable`, `data-shadcn-style`).
9. **Strict typed APIs & composition:** Explicit TypeScript props (no `any`), sensible defaults, `children` for composition, `variant`/`size` unions (no boolean-prop explosions), preserve native HTML attributes, forward refs where needed.
10. **Complete interactive states & a11y:** Account for default, hover, focus-visible (`2px` `--md-sys-color-focus-ring` with offset), active/pressed, selected, disabled (`0.38` content opacity), loading, error (`error` role + text/icon), and success states. Target WCAG AA contrast (`4.5:1` normal text, `3:1` large text/UI boundaries/focus rings). Minimum `44×44px` hit target on coarse pointers.
11. **Layer boundaries:** Keep foundations (`src/styles/m3/`), expressive & base primitives (`src/components/expressive/`, `src/components/ui/`), composites (`src/components/feedback/`, `src/components/mcp/`), and product domains separate. Never put backend API calls or server state inside generic UI components.
12. **Verification & testing:** Reusable components require unit tests for behavior/logic, accessibility checks, and passing `tsc -b --noEmit`, `pnpm run lint`, `pnpm run arch:check`, and `pnpm exec vitest run --project unit`.
