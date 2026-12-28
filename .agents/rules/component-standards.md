# Component Standards Rules

Mandatory rules for creating or modifying frontend components in `apps/frontend`.

Full specification: [docs/frontend/COMPONENT_STANDARDS.md](../../docs/frontend/COMPONENT_STANDARDS.md)

## Non-Negotiable Rules

1. **Reuse before creating:** Check `apps/frontend/src/components/` first. Extend or compose existing components instead of creating duplicates or parallel design systems.
2. **Tokens only:** Use semantic `--rfz-*` design tokens from `apps/frontend/src/styles/tokens.css` and `cn()` from `@/lib/utils`. No hardcoded hex/rgb colors or arbitrary one-off spacing, shadows, or radii. Support both `dark` and `light` themes and reduced motion.
3. **Zero radius by default:** Standard components use `0px` border radius. Rounded shapes are allowed only for specifically approved floating elements.
4. **No UI-density system (custom tokens only):** The app uses a single set of custom `--rfz-*` design tokens everywhere. Never introduce or reintroduce UI-density tokens, modes, or toggles — do not use `density`, `setDensity`, `data-density`, `data-shadcn-style`, `mira`, `lyra`, `comfortable`/`comfort`, or `compact` density concepts anywhere in styles, stores, settings, stories, or components.
5. **shadcn/ui as foundation:** Use the `shadcn` skill for base primitives where appropriate; customize via centralized tokens and composition, not scattered overrides.
6. **Strict typed APIs:** Explicit TypeScript props (no `any`), sensible defaults, `children` for composition, `variant`/`size` unions (no boolean-prop explosions), preserve native HTML attributes, forward refs where needed.
7. **Complete interactive states & a11y:** Account for default, hover, focus-visible, active, disabled, loading, and error states. Support keyboard navigation, focus management, semantic HTML, and ARIA where needed.
8. **Layer boundaries:** Keep primitives (`src/components/ui/`), composites (`src/components/`), features (`src/features/`), layouts, and utilities (`src/lib/`, `src/hooks/`) separate. Never put backend API calls or server state inside generic UI components.
9. **Testing & Storybook:** Reusable components require Storybook stories (`*.stories.tsx`), unit tests for behavior/logic, `@storybook/addon-a11y` / accessibility checks, and passing TypeScript validation.
