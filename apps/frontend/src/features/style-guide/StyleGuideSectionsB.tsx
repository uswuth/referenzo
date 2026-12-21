import { Moon, Sparkles, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useAppearanceStore } from "@/store/useAppearanceStore";

const SPACING_TOKENS = [
  { name: "--rfz-space-1", px: "4px", rem: "0.25rem", width: "16px", usage: "Micro icon/badge gap" },
  { name: "--rfz-space-2", px: "8px", rem: "0.5rem", width: "32px", usage: "Inline control gap" },
  { name: "--rfz-space-3", px: "12px", rem: "0.75rem", width: "48px", usage: "Compact panel padding" },
  { name: "--rfz-space-4", px: "16px", rem: "1rem", width: "64px", usage: "Comfortable panel gap" },
  { name: "--rfz-space-5", px: "20px", rem: "1.25rem", width: "80px", usage: "Comfortable panel padding" },
  { name: "--rfz-space-6", px: "24px", rem: "1.5rem", width: "96px", usage: "Inspector section rhythm" },
  { name: "--rfz-space-8", px: "32px", rem: "2rem", width: "128px", usage: "Section separation" },
  { name: "--rfz-space-12", px: "48px", rem: "3rem", width: "192px", usage: "Editorial block breathing room" },
];

const RADIUS_TOKENS = [
  { name: "Small", token: "--rfz-radius-sm", value: "4px", usage: "Tags, menu items, checkboxes" },
  { name: "Medium", token: "--rfz-radius-md", value: "8px", usage: "Buttons, inputs, tabs" },
  { name: "Popover", token: "--rfz-radius-popover", value: "10px", usage: "Dropdowns, popovers, command" },
  { name: "Panel", token: "--rfz-radius-panel", value: "12px / 0px", usage: "Adapts to Comfortable / Compact" },
  { name: "Dialog", token: "--rfz-radius-dialog", value: "14px", usage: "Modal overlays" },
  { name: "Full", token: "--rfz-radius-full", value: "9999px", usage: "Status badges, avatars" },
];

const ELEVATION_TIERS = [
  { tier: "L0", name: "App Canvas", token: "--rfz-surface-app", desc: "Base viewport foundation" },
  { tier: "L1", name: "Workspace", token: "--rfz-surface-workspace", desc: "Sidebar & navigation rail" },
  { tier: "L2", name: "Primary", token: "--rfz-surface-primary", desc: "Main content & reading pane" },
  { tier: "L3", name: "Secondary", token: "--rfz-surface-secondary", desc: "Nested inspector & table header" },
  { tier: "L4", name: "Elevated", token: "--rfz-surface-elevated", desc: "Active cards & node surfaces" },
  { tier: "L5", name: "Floating", token: "--rfz-surface-floating", desc: "Popovers & context menus" },
];

export function StyleGuideSectionsB() {
  const { theme, density, transparency, setTheme, setTransparency } = useAppearanceStore();

  return (
    <>
      <Separator />

      {/* SECTION 05 — THEME SYSTEM */}
      <section id="sec-05" className="rfz-reveal py-16 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
              05 / Theme System
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--rfz-fg)]">
              Live Application Theme Architecture
            </h2>
          </div>

          <div className="inline-flex rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] p-1">
            <Button
              size="sm"
              variant={theme === "dark" ? "default" : "ghost"}
              onClick={() => setTheme("dark")}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </Button>
            <Button
              size="sm"
              variant={theme === "light" ? "default" : "ghost"}
              onClick={() => setTheme("light")}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rfz-panel space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-[var(--rfz-fg-muted)]">
                Active: <code>[data-theme=&quot;{theme}&quot;]</code>
              </span>
              <Badge variant="success">Synchronized</Badge>
            </div>
            <Input placeholder="Search nodes by ref or constraint key…" readOnly value="auth.session.ttl" />
            <div className="flex flex-wrap gap-2">
              <Button size="sm">Primary Action</Button>
              <Button size="sm" variant="secondary">Secondary</Button>
              <Button size="sm" variant="outline">Outline</Button>
              <Button size="sm" variant="destructive">Delete</Button>
            </div>
          </div>

          <div className="rfz-panel space-y-3 bg-[var(--rfz-surface-secondary)]">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--rfz-fg-muted)]">
              Semantic Contrast Guarantee
            </span>
            <p className="text-sm leading-relaxed text-[var(--rfz-fg-secondary)]">
              Both themes resolve every foreground, border, input, and elevation token from CSS
              custom properties on <code>&lt;html&gt;</code>. Switching theme updates the entire
              application instantaneously without reload.
            </p>
            <div className="flex gap-2 pt-1">
              <Badge variant="info">Inherited</Badge>
              <Badge variant="warning">Overridden (d=1)</Badge>
              <Badge variant="destructive">Don&apos;t</Badge>
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* SECTION 06 — SPACING & LAYOUT SYSTEM */}
      <section id="sec-06" className="rfz-reveal py-16 space-y-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
            06 / Spacing &amp; Layout System
          </span>
          <span className="font-mono text-xs text-[var(--rfz-fg-subtle)]">
            Active density: <strong className="text-[var(--rfz-fg)]">{density}</strong>
          </span>
        </div>

        <div className="space-y-3">
          {SPACING_TOKENS.map((sp) => (
            <div
              key={sp.name}
              className="grid items-center gap-4 border-b border-[var(--rfz-border-subtle)] py-2.5 sm:grid-cols-[170px_90px_1fr_200px]"
            >
              <code className="font-mono text-xs text-[var(--rfz-fg)]">{sp.name}</code>
              <span className="font-mono text-xs text-[var(--rfz-fg-muted)]">
                {sp.px} / {sp.rem}
              </span>
              <div className="flex items-center">
                <div
                  className="h-3 rounded-[var(--rfz-radius-sm)] bg-[var(--rfz-primary)]"
                  style={{ width: sp.width }}
                />
              </div>
              <span className="text-xs text-[var(--rfz-fg-muted)]">{sp.usage}</span>
            </div>
          ))}
        </div>
      </section>

      <Separator />

      {/* SECTION 07 — RADIUS & GEOMETRY */}
      <section id="sec-07" className="rfz-reveal py-16 space-y-8">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
          07 / Radius &amp; Geometry
        </span>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {RADIUS_TOKENS.map((r) => (
            <div
              key={r.token}
              className="flex items-center gap-4 rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-4"
            >
              <div
                className="h-12 w-12 shrink-0 border-2 border-[var(--rfz-primary)] bg-[var(--rfz-surface-elevated)]"
                style={{ borderRadius: `var(${r.token})` }}
              />
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[var(--rfz-fg)]">{r.name}</p>
                <code className="block font-mono text-[11px] text-[var(--rfz-fg-muted)]">
                  {r.token} ({r.value})
                </code>
                <p className="text-xs text-[var(--rfz-fg-subtle)]">{r.usage}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Separator />

      {/* SECTION 08 — SURFACE, ELEVATION & MICA */}
      <section id="sec-08" className="rfz-reveal py-16 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
              08 / Surface, Elevation &amp; Mica Material
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--rfz-fg)]">
              Layered Depth &amp; Backdrop Translucency
            </h2>
          </div>

          <Button
            size="sm"
            variant={transparency ? "default" : "outline"}
            onClick={() => setTransparency(!transparency)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Mica Transparency: {transparency ? "Enabled" : "Disabled"}
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {ELEVATION_TIERS.map((tier) => (
            <div
              key={tier.tier}
              className="flex flex-col justify-between rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] p-4 min-h-28"
              style={{ backgroundColor: `var(${tier.token})` }}
            >
              <span className="font-mono text-[10px] text-[var(--rfz-primary)]">{tier.tier}</span>
              <div>
                <p className="text-xs font-semibold text-[var(--rfz-fg)]">{tier.name}</p>
                <p className="mt-0.5 text-[11px] text-[var(--rfz-fg-muted)]">{tier.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Real Backdrop Blur Demonstration */}
        <div className="relative overflow-hidden rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,var(--rfz-primary)_0%,transparent_45%),radial-gradient(circle_at_80%_70%,var(--rfz-info)_0%,transparent_42%)] opacity-35" />
          <div className="relative grid gap-6 md:grid-cols-2">
            <div className="rfz-mica-floating rounded-[var(--rfz-radius-popover)] border border-[var(--rfz-border-strong)] p-5 shadow-[var(--rfz-shadow-lg)]">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--rfz-fg)]">
                  Live Mica Floating Surface
                </span>
                <Badge variant={transparency ? "success" : "default"}>
                  {transparency ? "backdrop-filter: blur(18px)" : "Opaque Fallback"}
                </Badge>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--rfz-fg-secondary)]">
                Toggle Mica above to compare real translucent glass blur against the solid opaque
                surface fallback—preserving contrast in both modes.
              </p>
            </div>

            <div className="rounded-[var(--rfz-radius-popover)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-5 shadow-[var(--rfz-shadow-sm)]">
              <span className="text-sm font-semibold text-[var(--rfz-fg)]">
                Opaque Primary Reading Surface
              </span>
              <p className="mt-2 text-xs leading-relaxed text-[var(--rfz-fg-muted)]">
                Content-heavy editors, tables, and prose panels stay opaque so long-form reading
                contrast is never compromised.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
