import { EyeOff, Layers, LayoutGrid, Moon, RotateCcw, Sparkles, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useAppearanceStore } from "@/store/useAppearanceStore";

export function AppearanceSettingsPanel() {
  const {
    theme,
    density,
    transparency,
    reducedMotion,
    setTheme,
    setDensity,
    setTransparency,
    setReducedMotion,
    resetDefaults,
  } = useAppearanceStore();

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-base">Appearance &amp; Material</CardTitle>
          <CardDescription>
            Global visual tokens applied reactively across every Referenzo surface.
          </CardDescription>
        </div>
        <Button variant="ghost" size="sm" onClick={resetDefaults}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Theme */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--rfz-fg)]">Theme</p>
            <p className="text-xs text-[var(--rfz-fg-muted)]">
              Layered semantic surfaces for dark or daylight workspaces.
            </p>
          </div>
          <div className="inline-flex rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] p-1">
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

        {/* Layout Density */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--rfz-fg)]">Layout Density</p>
            <p className="text-xs text-[var(--rfz-fg-muted)]">
              Switch between Comfortable and Compact layout density.
            </p>
          </div>
          <div className="inline-flex rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] p-1">
            <Button
              type="button"
              size="sm"
              variant={density === "mira" ? "default" : "ghost"}
              onClick={() => setDensity("mira")}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Comfortable
            </Button>
            <Button
              type="button"
              size="sm"
              variant={density === "lyra" ? "default" : "ghost"}
              onClick={() => setDensity("lyra")}
            >
              <Layers className="h-3.5 w-3.5" />
              Compact
            </Button>
          </div>
        </div>

        <Separator />

        {/* Transparency */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 text-[var(--rfz-primary)]" />
            <div>
              <p className="text-sm font-medium text-[var(--rfz-fg)]">Transparency</p>
              <p className="text-xs text-[var(--rfz-fg-muted)]">
                Translucent surface depth across panels, overlays, and floating chrome.
              </p>
            </div>
          </div>
          <Switch
            aria-label="Toggle transparency"
            checked={transparency}
            onCheckedChange={setTransparency}
          />
        </div>

        <Separator />

        {/* Reduced Motion */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <EyeOff className="mt-0.5 h-4 w-4 text-[var(--rfz-fg-muted)]" />
            <div>
              <p className="text-sm font-medium text-[var(--rfz-fg)]">Reduced Motion</p>
              <p className="text-xs text-[var(--rfz-fg-muted)]">
                Minimize non-essential GSAP and layout animations (respects OS preference).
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
