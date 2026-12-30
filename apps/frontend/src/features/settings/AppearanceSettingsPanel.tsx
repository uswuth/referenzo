import { EyeOff, Moon, Palette, RotateCcw, Sparkles, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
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
    <Card className="border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-base text-[var(--md-sys-color-on-surface)]">
            Appearance &amp; Material 3 Expressive
          </CardTitle>
          <CardDescription className="text-[var(--md-sys-color-on-surface-variant)]">
            Global visual preferences shared across the Referenzo site, dashboard, and canvas.
          </CardDescription>
        </div>
        <Button variant="ghost" size="sm" onClick={resetDefaults}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Live Preview */}
        <div className="m3-surface-glass m3-surface-glass--high rounded-[var(--md-sys-shape-corner-large)] border p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                Preview
              </p>
              <p className="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                Context Space
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Graph overview · 12 nodes · 4 directives
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary-container)] px-3 py-1 text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]">
              {transparency ? "Translucent" : "Solid"}
            </span>
          </div>
        </div>

        {/* Theme */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">Theme</p>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Layered tonal surfaces for dark or daylight workspaces.
            </p>
          </div>
          <div className="inline-flex gap-1 rounded-[var(--md-sys-shape-corner-full)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-1">
            <Button
              type="button"
              size="sm"
              variant={theme === "dark" ? "default" : "ghost"}
              onClick={() => setTheme("dark")}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </Button>
            <Button
              type="button"
              size="sm"
              variant={theme === "light" ? "default" : "ghost"}
              onClick={() => setTheme("light")}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </Button>
          </div>
        </div>

        <Separator />

        {/* M3 Expressive Seed */}
        <div className="space-y-4">
          <div className="flex items-start gap-2.5">
            <Palette className="mt-0.5 h-4 w-4 text-[var(--md-sys-color-primary)]" />
            <div>
              <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                M3 Expressive seed
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Choose a tinted color seed or a standalone neutral palette (White, Grey, or Black).
              </p>
            </div>
          </div>

          <div className="space-y-2" role="radiogroup" aria-label="M3 Expressive seed">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Color Seeds
            </p>
            <div className="flex flex-wrap gap-1.5">
              {M3_SEED_OPTIONS.filter((seed) => seed.group === "expressive").map((seed) => {
                const active = m3Seed === seed.id;
                return (
                  <button
                    key={seed.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setM3Seed(seed.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[var(--md-sys-shape-corner-full)] border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                      active
                        ? "border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                        : "border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[var(--md-sys-shape-corner-full)] border border-black/15 dark:border-white/20"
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

            <p className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Neutral Themes
            </p>
            <div className="flex flex-wrap gap-1.5">
              {M3_SEED_OPTIONS.filter((seed) => seed.group === "neutral").map((seed) => {
                const active = m3Seed === seed.id;
                return (
                  <button
                    key={seed.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setM3Seed(seed.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[var(--md-sys-shape-corner-full)] border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                      active
                        ? "border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                        : "border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[var(--md-sys-shape-corner-full)] border border-[var(--md-sys-color-outline)]"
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

        <Separator />

        {/* Transparency */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 text-[var(--md-sys-color-primary)]" />
            <div>
              <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                Enable translucent / glass surfaces
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Layered backdrop blur on floating bars, inspectors, and overlays with solid fallback.
              </p>
            </div>
          </div>
          <Switch
            aria-label="Enable translucent / glass surfaces"
            checked={transparency}
            onCheckedChange={setTransparency}
          />
        </div>

        <Separator />

        {/* Reduced Motion */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <EyeOff className="mt-0.5 h-4 w-4 text-[var(--md-sys-color-on-surface-variant)]" />
            <div>
              <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                Reduced Motion
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Disables non-essential CSS transitions, GSAP timelines, Lenis scroll, and decorative canvas motion.
              </p>
            </div>
          </div>
          <Switch
            aria-label="Toggle reduced motion"
            checked={reducedMotion}
            onCheckedChange={setReducedMotion}
          />
        </div>
      </CardContent>
    </Card>
  );
}
