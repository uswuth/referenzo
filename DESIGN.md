---
version: alpha
name: Referenzo M3 Expressive
description: Material 3 Expressive design system for Referenzo's local-first context engineering workspace and marketing site.
colors:
  primary: "#6750a4"
  on-primary: "#ffffff"
  primary-container: "#eaddff"
  on-primary-container: "#21005d"
  secondary: "#625b71"
  on-secondary: "#ffffff"
  secondary-container: "#e8def8"
  on-secondary-container: "#1d192b"
  tertiary: "#7d5260"
  on-tertiary: "#ffffff"
  tertiary-container: "#ffd8e4"
  on-tertiary-container: "#31111d"
  error: "#b3261e"
  on-error: "#ffffff"
  error-container: "#f9dedc"
  on-error-container: "#410e0b"
  success: "#146c43"
  on-success: "#ffffff"
  warning: "#8f5b00"
  on-warning: "#ffffff"
  info: "#1b5e9c"
  on-info: "#ffffff"
  surface: "#fef7ff"
  on-surface: "#1d1b20"
  on-surface-variant: "#49454f"
  surface-container-lowest: "#ffffff"
  surface-container-low: "#f7f2fa"
  surface-container: "#f3edf7"
  surface-container-high: "#ece6f0"
  surface-container-highest: "#e6e0e9"
  outline: "#79747e"
  outline-variant: "#cac4d0"
  inverse-surface: "#322f35"
  inverse-on-surface: "#f5eff7"
  inverse-primary: "#d0bcff"
  dark:
    primary: "#d0bcff"
    on-primary: "#381e72"
    primary-container: "#4f378b"
    on-primary-container: "#eaddff"
    secondary: "#ccc2dc"
    on-secondary: "#332d41"
    secondary-container: "#4a4458"
    on-secondary-container: "#e8def8"
    tertiary: "#efb8c8"
    on-tertiary: "#492532"
    tertiary-container: "#633b48"
    on-tertiary-container: "#ffd8e4"
    error: "#f2b8b5"
    on-error: "#601410"
    success: "#7fdba7"
    on-success: "#003820"
    warning: "#f5c36a"
    on-warning: "#452b00"
    info: "#9bcaff"
    on-info: "#00325b"
    surface: "#141218"
    on-surface: "#e6e0e9"
    on-surface-variant: "#cac4d0"
    surface-container-lowest: "#0f0d13"
    surface-container-low: "#1d1b20"
    surface-container: "#211f26"
    surface-container-high: "#2b2930"
    surface-container-highest: "#36343b"
    outline: "#938f99"
    outline-variant: "#49454f"
typography:
  display-lg:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Display, system-ui, sans-serif"
    fontSize: 4rem
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: -0.03em
  headline-lg:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Display, system-ui, sans-serif"
    fontSize: 2.25rem
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: -0.02em
  title-lg:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Text, system-ui, sans-serif"
    fontSize: 1.375rem
    fontWeight: 600
    lineHeight: 1.27
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Text, system-ui, sans-serif"
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: 0.005em
  body-lg:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Text, system-ui, sans-serif"
    fontSize: 1.0625rem
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: 0.01em
  body-md:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Text, system-ui, sans-serif"
    fontSize: 0.9375rem
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0.015em
  label-lg:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Text, system-ui, sans-serif"
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.43
    letterSpacing: 0.01em
  label-md:
    fontFamily: "Roboto Flex, Inter, Segoe UI Variable Text, system-ui, sans-serif"
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: 0.04em
  mono-meta:
    fontFamily: "Cascadia Code, JetBrains Mono, ui-monospace, monospace"
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0.02em
rounded:
  none: 0px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  lg-increased: 20px
  xl: 28px
  xl-increased: 32px
  xxl: 48px
  full: 9999px
spacing:
  space-1: 4px
  space-2: 8px
  space-3: 12px
  space-4: 16px
  space-5: 20px
  space-6: 24px
  space-8: 32px
  space-10: 40px
  space-12: 48px
  space-16: 64px
  space-24: 96px
motion:
  spatial:
    duration: 480ms
    timingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)"
  effects:
    duration: 360ms
    timingFunction: "cubic-bezier(0.2, 0, 0, 1)"
  shape:
    duration: 360ms
    timingFunction: "cubic-bezier(0.2, 0.9, 0.25, 1)"
  short:
    duration: 180ms
    timingFunction: "cubic-bezier(0.2, 0, 0, 1)"
  long:
    duration: 540ms
    timingFunction: "cubic-bezier(0.2, 0, 0, 1)"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.full}"
  button-tonal:
    backgroundColor: "{colors.secondary-container}"
    textColor: "{colors.on-secondary-container}"
    rounded: "{rounded.full}"
  button-tertiary:
    backgroundColor: "{colors.tertiary-container}"
    textColor: "{colors.on-tertiary-container}"
    rounded: "{rounded.full}"
  surface-card:
    backgroundColor: "{colors.surface-container-low}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
  surface-dialog:
    backgroundColor: "{colors.surface-container-high}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.xl}"
  status-error:
    backgroundColor: "{colors.error-container}"
    textColor: "{colors.on-error-container}"
    rounded: "{rounded.xs}"
  status-success:
    backgroundColor: "{colors.success}"
    textColor: "{colors.on-success}"
    rounded: "{rounded.full}"
  status-warning:
    backgroundColor: "{colors.warning}"
    textColor: "{colors.on-warning}"
    rounded: "{rounded.full}"
  status-info:
    backgroundColor: "{colors.info}"
    textColor: "{colors.on-info}"
    rounded: "{rounded.full}"
  snackbar:
    backgroundColor: "{colors.inverse-surface}"
    textColor: "{colors.inverse-on-surface}"
    rounded: "{rounded.xs}"
---

## Overview

Referenzo is a local-first context engineering and knowledge orchestration platform for AI engineers. It uses **Material 3 Expressive (M3E)** across both the marketing site (`apps/frontend/src/site/`) and the product app shell (`apps/frontend/src/features/`).

- **Authoritative CSS tokens:** [`apps/frontend/src/styles/m3/m3-expressive-tokens.css`](apps/frontend/src/styles/m3/m3-expressive-tokens.css)
- **App token bridge:** [`apps/frontend/src/styles/tokens.css`](apps/frontend/src/styles/tokens.css)
- **Implementation notes & audit:** [`docs/frontend/design-system.md`](docs/frontend/design-system.md)
- **Format spec:** `npx @google/design.md lint DESIGN.md`

Material Web (`@material/web`) is in maintenance mode and does not implement M3 Expressive, so Referenzo implements M3E natively on the web with `--md-sys-*` CSS custom properties, spec-aligned React primitives, and dual-spring CSS motion.

## Colors

Depth is communicated through **tonal surface elevation** (`surface` → `surface-container-lowest/low/default/high/highest`), reserving shadows for floating chrome, menus, FABs, and dialogs.

- **Light & dark schemes:** Activated via both `[data-m3-theme]` (marketing site) and `[data-theme]` (app shell via `useAppearanceStore`).
- **Dynamic seed presets:** Violet (default `#6750a4`), Terracotta (`[data-m3-seed="terracotta"]`), Cobalt (`[data-m3-seed="cobalt"]`), and Emerald (`[data-m3-seed="emerald"]`).
- **Functional statuses:** `error`, `success`, `warning`, and `info` always pair color with text or icon — never color alone.
- **Accessibility:** ≥ `4.5:1` contrast for normal text, ≥ `3:1` for large text, UI boundaries, and focus rings.

## Typography

Use variable `Roboto Flex` / `Inter` for display, headlines, body, and controls; use `Cascadia Code` / `JetBrains Mono` for IDs, metadata, and technical readouts.

- Emphasized weights (`800` display, `700` headline/label, `600` title, `500` body) guide attention without relying on heavy borders.
- Apply `tabular-nums` to metrics, counts, timers, and IDs. Cap long-form prose near `65ch`.

## Spacing & Shape

- **8dp base grid** with `4px` half-step (`space-1` through `space-24`).
- **Expressive corner scale:** `0px` (`none`) through `48px` (`xxl`) plus `9999px` (`full`) for pills, buttons, badges, switches, avatars, and floating navigation chrome.
- Standard cards use `lg` (`16px`), dialogs use `xl` (`28px`), menus and text fields use `sm` (`8px`).

## Motion

M3 Expressive uses a **dual-spring motion system**:

- **Spatial springs** (`cubic-bezier(0.34, 1.56, 0.64, 1)`): Elastic overshoot for position, scale, and layout transitions.
- **Shape deceleration** (`cubic-bezier(0.2, 0.9, 0.25, 1)`): Non-overshooting spring for `border-radius` so corners never clamp to `0px`.
- **Effects spring** (`cubic-bezier(0.2, 0, 0, 1)`): Zero bounce for color and opacity.
- **Reduced motion:** Both `@media (prefers-reduced-motion: reduce)` and `[data-reduced-motion="true"]` collapse durations and disable non-essential motion.
- **GSAP & Lenis:** Scoped strictly to marketing and editorial pages; never mounted on the graph canvas.

## Components

- **Marketing site (`apps/frontend/src/site/`):** Already built with M3 Expressive (`SiteShell`, `HomePage`, `FeaturesPage`, `PricingPage`, `DownloadPage`, `DocsPage`, `SiteFooter`, `M3Primitives`, `M3Shapes`).
- **Shared M3 primitives (`m3-shared.css` / `M3Primitives.tsx`):** Magnetic pill buttons, connected button groups, rolling odometer digits, thick expressive slider with detents, wavy progress rail, and floating pill switcher.
- **App shell (`apps/frontend/src/components/ui/`):** Uses Radix/shadcn for accessible mechanics, bridged to `--md-sys-*` through `tokens.css`.
- **Do not** hardcode raw hex colors in component CSS — consume `--md-sys-*` semantic tokens only.
