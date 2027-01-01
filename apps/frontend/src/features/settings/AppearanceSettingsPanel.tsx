import { EyeOff, Moon, Palette, RotateCcw, Sparkles, Sun } from "lucide-react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
} from "@/components/expressive";
import { M3_SEED_OPTIONS, useAppearanceStore } from "@/store/useAppearanceStore";

export function AppearanceSettingsPanel() {
  const {
    theme,
    m3Seed,
    transparency,
    reducedMotion,
    setTheme,
    setM3Seed,
    setTransparency,
    setReducedMotion,
    resetDefaults,
  } = useAppearanceStore();

  return (
    <ExpressiveCard surface="low" radius="expressive" className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
            Appearance &amp; Material 3 Expressive
          </h2>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Global visual preferences shared across the Referenzo site, dashboard, and canvas.
          </p>
        </div>
        <ExpressiveButton
          type="button"
          variant="text"
          size="sm"
          leadingIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={resetDefaults}
        >
          Reset
        </ExpressiveButton>
      </div>

      {/* Live Preview */}
      <div className="m3-surface-glass m3-surface-glass--high m3-shape-card border border-[var(--md-sys-color-outline-variant)] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-primary)]">
              Preview
            </p>
            <p className="m3-type-title-medium truncate text-[var(--md-sys-color-on-surface)]">
              Context Space
            </p>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Graph overview · 12 nodes · 4 directives
            </p>
          </div>
          <ExpressiveBadge tone="primary">
            {transparency ? "Translucent" : "Solid"}
          </ExpressiveBadge>
        </div>
      </div>

      {/* Theme */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="m3-type-title-small text-[var(--md-sys-color-on-surface)]">Theme</p>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Layered tonal surfaces for dark or daylight workspaces.
          </p>
        </div>
        <div className="inline-flex items-center gap-1" role="group" aria-label="Color theme">
          <ExpressiveButton
            type="button"
            size="sm"
            variant={theme === "dark" ? "filled" : "tonal"}
            leadingIcon={<Moon className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setTheme("dark")}
          >
            Dark
          </ExpressiveButton>
          <ExpressiveButton
            type="button"
            size="sm"
            variant={theme === "light" ? "filled" : "tonal"}
            leadingIcon={<Sun className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setTheme("light")}
          >
            Light
          </ExpressiveButton>
        </div>
      </div>

      <div className="h-px bg-[var(--md-sys-color-outline-variant)]/60" />

      {/* M3 Expressive Seed */}
      <div className="space-y-4">
        <div className="flex items-start gap-2.5">
          <Palette
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
            aria-hidden="true"
          />
          <div>
            <p className="m3-type-title-small text-[var(--md-sys-color-on-surface)]">
              M3 Expressive seed
            </p>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Choose a tinted color seed or a standalone neutral palette (White, Grey, or Black).
            </p>
          </div>
        </div>

        <div className="space-y-2.5" role="radiogroup" aria-label="M3 Expressive seed">
          <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            Color Seeds
          </p>
          <div className="flex flex-wrap gap-2">
            {M3_SEED_OPTIONS.filter((seed) => seed.group === "expressive").map((seed) => {
              const active = m3Seed === seed.id;
              return (
                <button
                  key={seed.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setM3Seed(seed.id)}
                  className={`inline-flex h-9 cursor-pointer items-center gap-2 px-3.5 text-xs font-bold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                    active
                      ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                      : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
                  }`}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-[var(--md-sys-shape-corner-full)] border border-black/15 dark:border-white/20"
                    style={{
                      backgroundColor: theme === "dark" ? seed.swatchDark : seed.swatchLight,
                    }}
                    aria-hidden="true"
                  />
                  {seed.label}
                </button>
              );
            })}
          </div>

          <p className="pt-1 m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            Neutral Themes
          </p>
          <div className="flex flex-wrap gap-2">
            {M3_SEED_OPTIONS.filter((seed) => seed.group === "neutral").map((seed) => {
              const active = m3Seed === seed.id;
              return (
                <button
                  key={seed.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setM3Seed(seed.id)}
                  className={`inline-flex h-9 cursor-pointer items-center gap-2 px-3.5 text-xs font-bold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                    active
                      ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                      : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
                  }`}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-[var(--md-sys-shape-corner-full)] border border-[var(--md-sys-color-outline)]"
                    style={{ backgroundColor: seed.swatchLight }}
                    aria-hidden="true"
                  />
                  {seed.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="h-px bg-[var(--md-sys-color-outline-variant)]/60" />

      {/* Transparency */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <Sparkles
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
            aria-hidden="true"
          />
          <div>
            <p className="m3-type-title-small text-[var(--md-sys-color-on-surface)]">
              Enable translucent / glass surfaces
            </p>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Layered backdrop blur on floating bars, inspectors, and overlays with solid fallback.
            </p>
          </div>
        </div>
        <button
          id="appearance-transparency-toggle"
          name="transparency"
          type="button"
          role="switch"
          aria-checked={transparency}
          aria-label="Enable translucent / glass surfaces"
          onClick={() => setTransparency(!transparency)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-[var(--md-sys-shape-corner-full)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
            transparency
              ? "bg-[var(--md-sys-color-primary)]"
              : "bg-[var(--md-sys-color-surface-container-highest)] ring-1 ring-[var(--md-sys-color-outline)]"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-[var(--md-sys-shape-corner-full)] transition-transform ${
              transparency
                ? "translate-x-6 bg-[var(--md-sys-color-on-primary)]"
                : "translate-x-1 bg-[var(--md-sys-color-outline)]"
            }`}
          />
        </button>
      </div>

      <div className="h-px bg-[var(--md-sys-color-outline-variant)]/60" />

      {/* Reduced Motion */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <EyeOff
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
          <div>
            <p className="m3-type-title-small text-[var(--md-sys-color-on-surface)]">
              Reduced Motion
            </p>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Disables non-essential CSS transitions, GSAP timelines, Lenis scroll, and decorative canvas motion.
            </p>
          </div>
        </div>
        <button
          id="appearance-reduced-motion-toggle"
          name="reduced_motion"
          type="button"
          role="switch"
          aria-checked={reducedMotion}
          aria-label="Toggle reduced motion"
          onClick={() => setReducedMotion(!reducedMotion)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-[var(--md-sys-shape-corner-full)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
            reducedMotion
              ? "bg-[var(--md-sys-color-primary)]"
              : "bg-[var(--md-sys-color-surface-container-highest)] ring-1 ring-[var(--md-sys-color-outline)]"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-[var(--md-sys-shape-corner-full)] transition-transform ${
              reducedMotion
                ? "translate-x-6 bg-[var(--md-sys-color-on-primary)]"
                : "translate-x-1 bg-[var(--md-sys-color-outline)]"
            }`}
          />
        </button>
      </div>
    </ExpressiveCard>
  );
}
