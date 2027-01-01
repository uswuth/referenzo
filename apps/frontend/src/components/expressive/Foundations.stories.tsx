import type { Meta, StoryObj } from "@storybook/react-vite";
import { Compass, Layers, Network, Sparkles } from "lucide-react";
import { useRef } from "react";
import { animateEntranceStagger, useGSAP } from "@/lib/motion";
import {
  EXPRESSIVE_SHAPE_PATHS,
  ExpressiveIllustration,
  ExpressiveShape,
  type ExpressiveShapeKind,
} from "./shapes";

const meta: Meta = {
  title: "R1 Foundations/Material 3 Expressive",
  parameters: {
    layout: "padded",
  },
};

export default meta;
type Story = StoryObj;

const COLOR_ROLES = [
  { name: "Primary", bg: "var(--md-sys-color-primary)", fg: "var(--md-sys-color-on-primary)" },
  {
    name: "Primary Container",
    bg: "var(--md-sys-color-primary-container)",
    fg: "var(--md-sys-color-on-primary-container)",
  },
  { name: "Secondary", bg: "var(--md-sys-color-secondary)", fg: "var(--md-sys-color-on-secondary)" },
  {
    name: "Secondary Container",
    bg: "var(--md-sys-color-secondary-container)",
    fg: "var(--md-sys-color-on-secondary-container)",
  },
  { name: "Tertiary", bg: "var(--md-sys-color-tertiary)", fg: "var(--md-sys-color-on-tertiary)" },
  {
    name: "Tertiary Container",
    bg: "var(--md-sys-color-tertiary-container)",
    fg: "var(--md-sys-color-on-tertiary-container)",
  },
  { name: "Success", bg: "var(--md-sys-color-success)", fg: "var(--md-sys-color-on-success)" },
  { name: "Warning", bg: "var(--md-sys-color-warning)", fg: "var(--md-sys-color-on-warning)" },
  { name: "Error", bg: "var(--md-sys-color-error)", fg: "var(--md-sys-color-on-error)" },
  { name: "Info", bg: "var(--md-sys-color-info)", fg: "var(--md-sys-color-on-info)" },
];

const SURFACE_LADDER = [
  { label: "surface", cls: "m3-surface" },
  { label: "container-lowest", cls: "m3-surface-lowest" },
  { label: "container-low", cls: "m3-surface-low" },
  { label: "container", cls: "m3-surface-container" },
  { label: "container-high", cls: "m3-surface-high" },
  { label: "container-highest", cls: "m3-surface-highest" },
];

export const ColorAndTonalSurfaces: Story = {
  render: () => (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="m3-type-headline-medium">Color Roles</h2>
        <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
          Switch Theme, Seed, and Glass in the Storybook toolbar to verify every role across all schemes.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {COLOR_ROLES.map((role) => (
            <div
              key={role.name}
              className="m3-shape-card flex min-h-24 flex-col justify-between p-4"
              style={{ backgroundColor: role.bg, color: role.fg }}
            >
              <span className="m3-type-label-medium">{role.name}</span>
              <span className="m3-type-mono text-[11px] opacity-80">paired on-role</span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="m3-type-headline-medium">Tonal Surface Ladder</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {SURFACE_LADDER.map((tier) => (
            <div
              key={tier.label}
              className={`${tier.cls} m3-shape-card flex min-h-24 flex-col justify-end p-4`}
            >
              <span className="m3-type-label-small text-[var(--md-sys-color-on-surface-variant)]">
                {tier.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="m3-type-headline-medium">Layered & Glass Surfaces</h2>
        <div className="m3-shape-card-expressive m3-surface-expressive relative flex min-h-40 items-center justify-center p-8">
          <div className="m3-surface-floating m3-shape-panel max-w-md p-6">
            <div className="m3-type-title-medium">Floating Chrome Surface</div>
            <p className="m3-type-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
              Uses .m3-surface-floating with --rfz-glass-* and graceful solid fallback when transparency is disabled.
            </p>
          </div>
        </div>
      </section>
    </div>
  ),
};

const TYPE_SPECIMENS = [
  { label: "Display Large", cls: "m3-type-display-large", sample: "Context as Material" },
  { label: "Display Medium", cls: "m3-type-display-medium", sample: "Structured Knowledge" },
  { label: "Headline Large", cls: "m3-type-headline-large", sample: "Workspace Overview" },
  { label: "Headline Medium", cls: "m3-type-headline-medium", sample: "Context Spaces" },
  { label: "Headline Small", cls: "m3-type-headline-small", sample: "Active Directives" },
  { label: "Title Large", cls: "m3-type-title-large", sample: "MCP Agent Delivery" },
  { label: "Title Medium", cls: "m3-type-title-medium", sample: "Architecture Graph" },
  { label: "Title Small", cls: "m3-type-title-small", sample: "Verification Status" },
  {
    label: "Body Large",
    cls: "m3-type-body-large",
    sample: "Human-owned knowledge stays canonical and flows cleanly to external AI agents.",
  },
  {
    label: "Body Medium",
    cls: "m3-type-body-medium",
    sample: "Select a Context Space or Directive to inspect relationships and dependencies.",
  },
  {
    label: "Body Small",
    cls: "m3-type-body-small",
    sample: "Updated 4 minutes ago · 12 nodes · 18 relationships",
  },
  { label: "Label Large", cls: "m3-type-label-large", sample: "Open Context Canvas" },
  { label: "Label Medium", cls: "m3-type-label-medium", sample: "Verified" },
  { label: "Label Small", cls: "m3-type-label-small", sample: "SNAPSHOT V4" },
];

export const TypographyScale: Story = {
  render: () => (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="m3-type-headline-medium">Typography Scale</h2>
        <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
          Emphasized display/headline weights create editorial hierarchy; tabular numerals align metrics.
        </p>
      </div>
      <div className="m3-shape-card m3-surface-low divide-y divide-[var(--md-sys-color-outline-variant)] p-2">
        {TYPE_SPECIMENS.map((item) => (
          <div key={item.label} className="flex flex-col gap-1 px-4 py-3 md:flex-row md:items-baseline md:gap-6">
            <span className="m3-type-mono w-36 shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {item.label}
            </span>
            <span className={item.cls}>{item.sample}</span>
          </div>
        ))}
      </div>
    </div>
  ),
};

const SHAPE_ROLES = [
  { role: "chip", cls: "m3-shape-chip", size: "h-12 w-24" },
  { role: "field", cls: "m3-shape-field", size: "h-12 w-36" },
  { role: "fab", cls: "m3-shape-fab", size: "h-16 w-16" },
  { role: "card", cls: "m3-shape-card", size: "h-20 w-28" },
  { role: "card-expressive", cls: "m3-shape-card-expressive", size: "h-24 w-36" },
  { role: "button", cls: "m3-shape-button", size: "h-12 w-28" },
  { role: "dialog", cls: "m3-shape-dialog", size: "h-24 w-36" },
  { role: "hero", cls: "m3-shape-hero", size: "h-28 w-44" },
];

const ALL_SHAPES = Object.keys(EXPRESSIVE_SHAPE_PATHS) as ExpressiveShapeKind[];

export const ShapesAndIllustrations: Story = {
  render: () => (
    <div className="space-y-10">
      <section className="space-y-4">
        <h2 className="m3-type-headline-medium">Semantic Shape Roles</h2>
        <div className="flex flex-wrap items-end gap-4">
          {SHAPE_ROLES.map((item) => (
            <div key={item.role} className="flex flex-col items-center gap-2">
              <div
                className={`${item.cls} ${item.size} m3-surface-high flex items-center justify-center border border-[var(--md-sys-color-outline-variant)]`}
              />
              <span className="m3-type-label-small text-[var(--md-sys-color-on-surface-variant)]">
                {item.role}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="m3-type-headline-medium">Organic M3 Expressive Shapes</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {ALL_SHAPES.map((shape, index) => (
            <div
              key={shape}
              className="m3-shape-card m3-surface-low flex flex-col items-center gap-3 p-5"
            >
              <ExpressiveShape
                shape={shape}
                tone={
                  index % 3 === 0
                    ? "primary-container"
                    : index % 3 === 1
                      ? "secondary-container"
                      : "tertiary-container"
                }
                className="h-20 w-20"
              />
              <span className="m3-type-label-medium">{shape}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="m3-type-headline-medium">Illustration Compositions</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="m3-shape-card-expressive m3-surface-low flex flex-col items-center gap-3 p-6">
            <ExpressiveIllustration variant="spaces" icon={<Layers className="h-7 w-7" />} />
            <span className="m3-type-title-small">Context Spaces</span>
          </div>
          <div className="m3-shape-card-expressive m3-surface-low flex flex-col items-center gap-3 p-6">
            <ExpressiveIllustration variant="directives" icon={<Compass className="h-7 w-7" />} />
            <span className="m3-type-title-small">Directives</span>
          </div>
          <div className="m3-shape-card-expressive m3-surface-low flex flex-col items-center gap-3 p-6">
            <ExpressiveIllustration variant="graph" icon={<Network className="h-7 w-7" />} />
            <span className="m3-type-title-small">Context Graph</span>
          </div>
          <div className="m3-shape-card-expressive m3-surface-low flex flex-col items-center gap-3 p-6">
            <ExpressiveIllustration variant="agents" icon={<Sparkles className="h-7 w-7" />} />
            <span className="m3-type-title-small">MCP Agents</span>
          </div>
        </div>
      </section>
    </div>
  ),
};

function MotionDemo() {
  const containerRef = useRef<HTMLDivElement>(null);

  const replay = () => {
    if (!containerRef.current) return;
    const items = containerRef.current.querySelectorAll("[data-motion-item]");
    animateEntranceStagger(items, { y: 20, stagger: 0.06 });
  };

  useGSAP(
    () => {
      if (!containerRef.current) return;
      const items = containerRef.current.querySelectorAll("[data-motion-item]");
      animateEntranceStagger(items, { y: 20, stagger: 0.06 });
    },
    { scope: containerRef },
  );

  return (
    <div ref={containerRef} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="m3-type-headline-medium">Motion & Dual-Spring Choreography</h2>
          <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
            GSAP coordinates entrance staggers; CSS handles hover/focus/press using non-overshooting shape easing.
          </p>
        </div>
        <button
          type="button"
          onClick={replay}
          className="m3-interactive m3-shape-button m3-type-label-large cursor-pointer bg-[var(--md-sys-color-primary)] px-6 py-3 text-[var(--md-sys-color-on-primary)]"
        >
          Replay Entrance
        </button>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {["Spatial Spring", "Shape Ease", "Effects Curve", "Reduced Motion"].map((title, idx) => (
          <div
            key={title}
            data-motion-item
            className="m3-interactive m3-shape-card-expressive m3-surface-container flex min-h-32 flex-col justify-between p-5"
          >
            <span className="m3-type-label-small text-[var(--md-sys-color-primary)]">
              0{idx + 1}
            </span>
            <span className="m3-type-title-medium">{title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const MotionChoreography: Story = {
  render: () => <MotionDemo />,
};
