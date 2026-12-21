import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

interface ColorTokenSpec {
  name: string;
  token: string;
  darkHex: string;
  lightHex: string;
  rgb: string;
  hsl: string;
  usage: string;
}

const COLOR_GROUPS: Array<{ title: string; items: ColorTokenSpec[] }> = [
  {
    title: "Brand & Interactive",
    items: [
      {
        name: "Primary",
        token: "--rfz-primary",
        darkHex: "#3B82F6",
        lightHex: "#2563EB",
        rgb: "59, 130, 246",
        hsl: "217° 91% 60%",
        usage: "Primary actions, active node focus, context path edges",
      },
      {
        name: "Focus Ring",
        token: "--rfz-ring",
        darkHex: "#60A5FA",
        lightHex: "#2563EB",
        rgb: "96, 165, 250",
        hsl: "213° 94% 68%",
        usage: "Keyboard focus outlines across all interactive primitives",
      },
      {
        name: "Accent Surface",
        token: "--rfz-accent",
        darkHex: "#1E293B",
        lightHex: "#E2E8F0",
        rgb: "30, 41, 59",
        hsl: "217° 33% 17%",
        usage: "Selected list rows, secondary pills, hover highlights",
      },
    ],
  },
  {
    title: "Surface Depth Ramp",
    items: [
      {
        name: "App Canvas",
        token: "--rfz-surface-app",
        darkHex: "#090B10",
        lightHex: "#EEF1F6",
        rgb: "9, 11, 16",
        hsl: "223° 28% 5%",
        usage: "Lowest root viewport layer beneath workspace rails",
      },
      {
        name: "Primary Panel",
        token: "--rfz-surface-primary",
        darkHex: "#131722",
        lightHex: "#F8F9FC",
        rgb: "19, 23, 34",
        hsl: "224° 28% 10%",
        usage: "Main editor panes, document reading surface, inspector body",
      },
      {
        name: "Elevated",
        token: "--rfz-surface-elevated",
        darkHex: "#1E2433",
        lightHex: "#FFFFFF",
        rgb: "30, 36, 51",
        hsl: "223° 26% 16%",
        usage: "Graph node cards, active tabs, raised toolbars",
      },
      {
        name: "Floating / Mica",
        token: "--rfz-surface-floating",
        darkHex: "#232A3B",
        lightHex: "#FFFFFF",
        rgb: "35, 42, 59",
        hsl: "223° 25% 18%",
        usage: "Popovers, dropdowns, context menus, command palette",
      },
    ],
  },
  {
    title: "Semantic Status",
    items: [
      {
        name: "Success",
        token: "--rfz-success",
        darkHex: "#10B981",
        lightHex: "#059669",
        rgb: "16, 185, 129",
        hsl: "160° 84% 39%",
        usage: "Healthy connections, passing constraints, completed tasks",
      },
      {
        name: "Warning",
        token: "--rfz-warning",
        darkHex: "#F59E0B",
        lightHex: "#D97706",
        rgb: "245, 158, 11",
        hsl: "38° 92% 50%",
        usage: "Overridden ancestor rules, stale snapshots, drift notices",
      },
      {
        name: "Destructive",
        token: "--rfz-destructive",
        darkHex: "#EF4444",
        lightHex: "#DC2626",
        rgb: "239, 68, 68",
        hsl: "0° 84% 60%",
        usage: "Don't constraints, validation errors, destructive confirms",
      },
      {
        name: "Information",
        token: "--rfz-info",
        darkHex: "#38BDF8",
        lightHex: "#0284C7",
        rgb: "56, 189, 248",
        hsl: "199° 93% 60%",
        usage: "Inherited rule badges, MCP trace metadata, runtime tags",
      },
    ],
  },
];

export function StyleGuideSectionsA() {
  return (
    <>
      {/* SECTION 01 — EDITORIAL COVER */}
      <section id="sec-01" className="rfz-reveal grid gap-10 pb-16 lg:grid-cols-[1.35fr_0.95fr] lg:items-end">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-[var(--rfz-radius-sm)] bg-[var(--rfz-primary)] font-mono text-xs font-bold text-[var(--rfz-primary-fg)]">
              R
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--rfz-fg-muted)]">
              Referenzo Design Specimen · Edition 01
            </span>
          </div>

          <h1 className="text-4xl font-semibold leading-[0.98] tracking-[-0.035em] text-[var(--rfz-fg)] sm:text-6xl">
            Structured Context.
            <br />
            <span className="text-[var(--rfz-fg-muted)]">Tactile Precision.</span>
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-[var(--rfz-fg-secondary)]">
            A desktop-grade visual language engineered for AI context orchestration—combining
            quiet surface hierarchy, adaptive density, Mica translucency, and intentional motion.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2 font-mono text-xs text-[var(--rfz-fg-muted)]">
            <span>SPEC v1.0</span>
            <span>·</span>
            <span>TOKENS: --rfz-*</span>
            <span>·</span>
            <span>ENGINE: GSAP + RADIX</span>
          </div>
        </div>

        {/* Abstract Architectural Specimen Artwork */}
        <div className="relative h-64 overflow-hidden rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-workspace)] p-6">
          <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(var(--rfz-border-strong)_1px,transparent_1px)] [background-size:16px_16px]" />
          <div className="relative h-full w-full">
            <div className="absolute left-2 top-2 h-28 w-44 rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-3 shadow-[var(--rfz-shadow-sm)]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rfz-fg-muted)]">
                L1 · Primary
              </div>
              <div className="mt-2 h-2 w-20 rounded-full bg-[var(--rfz-primary)]" />
              <div className="mt-1.5 h-1.5 w-28 rounded-full bg-[var(--rfz-border-strong)]" />
            </div>
            <div className="rfz-mica-floating absolute bottom-2 right-2 h-32 w-52 rounded-[var(--rfz-radius-popover)] border border-[var(--rfz-border-strong)] p-3.5 shadow-[var(--rfz-shadow-lg)]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--rfz-fg)]">
                  L4 · Mica Overlay
                </span>
                <Badge variant="info">rfz_live</Badge>
              </div>
              <p className="mt-2 text-xs text-[var(--rfz-fg-muted)]">
                Translucent depth preserves spatial context behind floating inspectors.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* SECTION 02 — DESIGN PHILOSOPHY */}
      <section id="sec-02" className="rfz-reveal py-16">
        <div className="mb-10 flex flex-wrap items-baseline justify-between gap-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
            02 / Design Philosophy
          </span>
          <span className="font-mono text-xs text-[var(--rfz-fg-subtle)]">
            6 non-negotiable visual rules
          </span>
        </div>

        <div className="grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["01", "Visual Hierarchy", "Typography scale, contrast, and spacing carry structure before borders ever appear."],
            ["02", "Spatial Balance", "Generous negative space in Comfortable mode; crisp shared edges in Compact mode."],
            ["03", "Surface Depth", "Six semantic elevation tiers distinguish workspace rails, panes, and floating popovers."],
            ["04", "Typography-Led", "Monospace metadata anchors human-readable prose without heavy chrome."],
            ["05", "System Consistency", "Zero hardcoded hex values inside components—every pixel resolves from --rfz-*."],
            ["06", "Functional Minimalism", "Motion and translucency serve orientation and clarity, never decoration."],
          ].map(([num, title, desc]) => (
            <div key={num} className="space-y-2 border-t border-[var(--rfz-border)] pt-4">
              <span className="font-mono text-xs text-[var(--rfz-primary)]">{num}</span>
              <h2 className="text-lg font-medium tracking-tight text-[var(--rfz-fg)]">{title}</h2>
              <p className="text-sm leading-relaxed text-[var(--rfz-fg-muted)]">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <Separator />

      {/* SECTION 03 — TYPOGRAPHY SYSTEM */}
      <section id="sec-03" className="rfz-reveal py-16 space-y-10">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
            03 / Typography System
          </span>
          <span className="font-mono text-xs text-[var(--rfz-fg-subtle)]">
            Sans (--rfz-font-sans) · Mono (--rfz-font-mono)
          </span>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-6">
            <div className="border-b border-[var(--rfz-border)] pb-4">
              <span className="font-mono text-[11px] text-[var(--rfz-fg-subtle)]">
                Display · 48px / 1.02 / -0.03em · 600
              </span>
              <p className="mt-1 text-5xl font-semibold leading-[1.02] tracking-[-0.03em] text-[var(--rfz-fg)]">
                Context Graph
              </p>
            </div>

            {[
              ["H1 · 30px / 1.15 / -0.02em · 600", "text-3xl font-semibold leading-[1.15] tracking-[-0.02em]", "Workspace Architecture & Rules"],
              ["H2 · 22px / 1.25 / -0.015em · 600", "text-[22px] font-semibold leading-[1.25] tracking-[-0.015em]", "Constraint Inheritance Pipeline"],
              ["H3 · 16px / 1.35 / -0.01em · 600", "text-base font-semibold leading-[1.35] tracking-[-0.01em]", "Design Token Inspector"],
              ["H4 · 14px / 1.4 / 0em · 600", "text-sm font-semibold leading-[1.4]", "Subgraph Selection Metadata"],
              ["Body Large · 16px / 1.65", "text-base leading-[1.65] text-[var(--rfz-fg-secondary)]", "Select exact nodes and descendants to mint an immutable context reference ID."],
              ["Body Regular · 14px / 1.6", "text-sm leading-[1.6] text-[var(--rfz-fg-secondary)]", "Child nodes inherit parent constraints automatically unless detached with /override."],
              ["Body Small · 12px / 1.5", "text-xs leading-[1.5] text-[var(--rfz-fg-muted)]", "Last reconciled 4s ago · 14 active constraints · 1,280 est. tokens"],
              ["Overline · 11px / +0.18em · Mono Uppercase", "font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--rfz-fg-muted)]", "MCP RESOURCE · REFERENZO://CONTEXT/RFZ_SNAP_01J"],
              ["Code · 13px / 1.5 · JetBrains Mono", "font-mono text-[13px] text-[var(--rfz-primary)]", "const pack = await mcp.resolveContext(\"rfz_snap_01J9X\");"],
            ].map(([meta, cls, sample]) => (
              <div key={meta} className="grid gap-1 border-b border-[var(--rfz-border-subtle)] pb-3 sm:grid-cols-[240px_1fr] sm:items-baseline">
                <span className="font-mono text-[11px] text-[var(--rfz-fg-subtle)]">{meta}</span>
                <p className={cls}>{sample}</p>
              </div>
            ))}
          </div>

          <div className="rfz-panel space-y-5 self-start">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--rfz-fg-muted)]">
              Character &amp; Numeral Specimen
            </span>
            <p className="text-2xl font-medium tracking-tight text-[var(--rfz-fg)]">
              Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz
            </p>
            <p className="font-mono text-lg text-[var(--rfz-fg-secondary)]">
              0123456789 · !?@#%&amp;*()[]&#123;&#125;/\
            </p>
            <div className="grid grid-cols-3 gap-2 pt-2 font-mono text-xs text-[var(--rfz-fg-muted)]">
              <div className="rounded bg-[var(--rfz-surface-secondary)] p-2">
                <span className="block text-[var(--rfz-fg)] font-normal">400</span>Regular
              </div>
              <div className="rounded bg-[var(--rfz-surface-secondary)] p-2">
                <span className="block text-[var(--rfz-fg)] font-medium">500</span>Medium
              </div>
              <div className="rounded bg-[var(--rfz-surface-secondary)] p-2">
                <span className="block text-[var(--rfz-fg)] font-semibold">600</span>Semibold
              </div>
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* SECTION 04 — COLOUR SYSTEM */}
      <section id="sec-04" className="rfz-reveal py-16 space-y-10">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--rfz-fg-muted)]">
            04 / Colour System
          </span>
          <span className="font-mono text-xs text-[var(--rfz-fg-subtle)]">
            Semantic tokens · Zero hardcoded component colors
          </span>
        </div>

        <div className="space-y-10">
          {COLOR_GROUPS.map((group) => (
            <div key={group.title} className="space-y-4">
              <h3 className="text-sm font-semibold text-[var(--rfz-fg)]">{group.title}</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {group.items.map((item) => (
                  <div
                    key={item.token}
                    className="overflow-hidden rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)]"
                  >
                    <div
                      className="h-20 w-full border-b border-[var(--rfz-border)]"
                      style={{ backgroundColor: `var(${item.token})` }}
                    />
                    <div className="space-y-1.5 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-[var(--rfz-fg)]">{item.name}</span>
                        <code className="font-mono text-[10px] text-[var(--rfz-fg-muted)]">{item.token}</code>
                      </div>
                      <div className="space-y-0.5 font-mono text-[10px] text-[var(--rfz-fg-subtle)]">
                        <div>HEX: {item.darkHex} / {item.lightHex}</div>
                        <div>RGB: {item.rgb}</div>
                        <div>HSL: {item.hsl}</div>
                      </div>
                      <p className="pt-1 text-xs text-[var(--rfz-fg-muted)]">{item.usage}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
