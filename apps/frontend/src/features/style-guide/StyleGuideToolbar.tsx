import { EyeOff, Moon, Sparkles, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppearanceStore } from "@/store/useAppearanceStore";

const SECTIONS = [
  { id: "sec-01", label: "01 Cover" },
  { id: "sec-02", label: "02 Philosophy" },
  { id: "sec-03", label: "03 Typography" },
  { id: "sec-04", label: "04 Colour" },
  { id: "sec-05", label: "05 Themes" },
  { id: "sec-06", label: "06 Spacing" },
  { id: "sec-07", label: "07 Geometry" },
  { id: "sec-08", label: "08 Surfaces" },
  { id: "sec-09", label: "09 Components" },
  { id: "sec-10", label: "10 Motion" },
  { id: "sec-12", label: "11 Guidelines" },
];

export function StyleGuideToolbar() {
  const {
    theme,
    transparency,
    reducedMotion,
    setTheme,
    setTransparency,
    setReducedMotion,
  } = useAppearanceStore();

  return (
    <TooltipProvider delayDuration={200}>
      <header className="rfz-mica-floating sticky top-3 z-40 mb-8 flex flex-wrap items-center justify-between gap-3 rounded-[var(--rfz-radius-popover)] border border-[var(--rfz-border-strong)] px-3.5 py-2 shadow-[var(--rfz-shadow-md)]">
        <nav aria-label="Style guide sections" className="flex flex-wrap items-center gap-1">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="rounded-[var(--rfz-radius-sm)] px-2 py-1 font-mono text-[11px] text-[var(--rfz-fg-muted)] transition-colors hover:bg-[var(--rfz-surface-elevated)] hover:text-[var(--rfz-fg)]"
            >
              {s.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="secondary"
                aria-label="Toggle theme"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span className="capitalize">{theme}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Switch global Light / Dark theme</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant={transparency ? "default" : "outline"}
                aria-label="Toggle transparency"
                onClick={() => setTransparency(!transparency)}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Transparency
              </Button>
            </TooltipTrigger>
            <TooltipContent>Translucent surfaces: {transparency ? "On" : "Off"}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant={reducedMotion ? "default" : "outline"}
                aria-label="Toggle reduced motion"
                onClick={() => setReducedMotion(!reducedMotion)}
              >
                <EyeOff className="h-3.5 w-3.5" />
                {reducedMotion ? "Reduced" : "Motion"}
              </Button>
            </TooltipTrigger>
            <TooltipContent>Reduced motion: {reducedMotion ? "On" : "Off"}</TooltipContent>
          </Tooltip>
        </div>
      </header>
    </TooltipProvider>
  );
}
