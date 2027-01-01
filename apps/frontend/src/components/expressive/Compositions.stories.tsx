import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRight, Compass, Layers, MousePointer2, Network, Plus, Sparkles } from "lucide-react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveIconButton,
  ExpressiveShape,
} from "./index";

const meta: Meta = {
  title: "R1 Foundations/Composition Patterns",
  parameters: {
    layout: "padded",
  },
};

export default meta;
type Story = StoryObj;

export const EditorialHeroAndBento: Story = {
  render: () => (
    <div className="space-y-10">
      {/* 1. Editorial Hero: 7fr / 4fr unequal split */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m3-type-title-large">editorial-hero</h2>
          <span className="m3-type-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            7fr / 4fr asymmetric split
          </span>
        </div>

        <div className="m3-comp-editorial-hero">
          <ExpressiveCard
            surface="expressive"
            radius="expressive"
            className="relative flex min-h-64 flex-col justify-between overflow-hidden p-8"
          >
            <div className="relative z-10 space-y-2">
              <ExpressiveBadge tone="secondary">WORKSPACE OVERVIEW</ExpressiveBadge>
              <h1 className="m3-type-display-medium text-[var(--md-sys-color-on-primary-container)]">
                Build with context.
              </h1>
              <p className="m3-type-body-large max-w-lg text-[var(--md-sys-color-on-primary-container)]/85">
                Organize knowledge, directives, and agent delivery inside one structured workspace.
              </p>
            </div>
            <div className="relative z-10 flex items-center gap-3 pt-4">
              <div className="relative inline-flex items-center justify-center">
                <ExpressiveShape
                  shape="sunburst"
                  tone="primary"
                  className="pointer-events-none absolute -inset-4 h-20 w-20 opacity-18"
                />
                <ExpressiveButton leadingIcon={<Plus className="h-4 w-4" />}>
                  New Context Space
                </ExpressiveButton>
              </div>
            </div>
          </ExpressiveCard>

          <ExpressiveCard
            surface="high"
            radius="expressive"
            className="relative flex min-h-64 flex-col justify-between overflow-hidden p-7"
          >
            <ExpressiveShape
              shape="arch"
              tone="tertiary-container"
              className="pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 opacity-75"
            />
            <div className="relative z-10 space-y-1">
              <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                Active Spaces
              </span>
              <div className="m3-type-display-large m3-type-numeric text-[var(--md-sys-color-on-surface)]">
                08
              </div>
            </div>
            <p className="m3-type-body-small relative z-10 max-w-[20ch] text-[var(--md-sys-color-on-surface-variant)]">
              Explore connected spaces and active directives.
            </p>
          </ExpressiveCard>
        </div>
      </section>

      {/* 2. Asymmetric Bento: 7 / 5 then 8 / 4 */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m3-type-title-large">asymmetric-bento</h2>
          <span className="m3-type-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            12-column responsive grid
          </span>
        </div>

        <div className="m3-comp-bento">
          <ExpressiveCard surface="low" radius="expressive" className="m3-comp-bento__primary flex min-h-44 flex-col justify-between p-6">
            <span className="m3-type-label-medium text-[var(--md-sys-color-primary)]">Primary Anchor (7 cols)</span>
            <p className="m3-type-headline-small">
              Variable proportions direct attention faster than uniform cards.
            </p>
          </ExpressiveCard>

          <ExpressiveCard surface="container" radius="expressive" className="m3-comp-bento__feature flex min-h-44 flex-col justify-between p-6">
            <span className="m3-type-label-medium text-[var(--md-sys-color-tertiary)]">Feature Panel (5 cols)</span>
            <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
              Secondary context balanced against the primary visual anchor.
            </p>
          </ExpressiveCard>

          <ExpressiveCard surface="container" radius="default" className="m3-comp-bento__supporting flex min-h-36 flex-col justify-between p-5">
            <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Supporting (4 cols)
            </span>
            <div className="m3-type-headline-large m3-type-numeric">24</div>
          </ExpressiveCard>

          <ExpressiveCard surface="low" radius="expressive" className="m3-comp-bento__wide flex min-h-36 flex-col justify-between p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="m3-type-title-medium">Wide Information Band (8 cols)</span>
              <ArrowRight className="h-4 w-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            </div>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Ideal for recent files, activity feeds, or scoped summaries that span wider than KPI tiles.
            </p>
          </ExpressiveCard>
        </div>
      </section>
    </div>
  ),
};

export const CollectionSplitAndFloating: Story = {
  render: () => (
    <div className="space-y-10">
      {/* 3. Expressive Collection: 7 / 5 rhythmic cover cards */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m3-type-title-large">expressive-collection</h2>
          <span className="m3-type-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Context Spaces &amp; Directives
          </span>
        </div>

        <div className="m3-comp-collection">
          <ExpressiveCard
            surface="low"
            radius="expressive"
            interactive
            className="m3-comp-collection__lead flex min-h-48 flex-col justify-between p-6"
          >
            <div className="m3-shape-card flex h-12 w-12 items-center justify-center bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="m3-type-title-large">Core Architecture</h3>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                Lead card receives larger horizontal proportion for featured spaces.
              </p>
            </div>
          </ExpressiveCard>

          <ExpressiveCard
            surface="container"
            radius="expressive"
            interactive
            className="m3-comp-collection__item flex min-h-48 flex-col justify-between p-6"
          >
            <div className="m3-shape-card flex h-12 w-12 items-center justify-center bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="m3-type-title-large">MCP Directives</h3>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                Paired companion card with calm tonal separation.
              </p>
            </div>
          </ExpressiveCard>
        </div>
      </section>

      {/* 4. Split Feature + Contained Information Group */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m3-type-title-large">split-feature &amp; contained-information-group</h2>
          <span className="m3-type-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            1fr / 340px
          </span>
        </div>

        <div className="m3-comp-split">
          <ExpressiveCard surface="low" radius="expressive" className="min-h-48 p-6">
            <h3 className="m3-type-title-large">Primary Management Surface</h3>
            <p className="m3-type-body-medium mt-2 max-w-[60ch] text-[var(--md-sys-color-on-surface-variant)]">
              Keeps primary workspace lists clean and readable while secondary metadata sits inside a dedicated tonal group.
            </p>
          </ExpressiveCard>

          <aside className="m3-comp-group">
            <div className="px-2 py-1">
              <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                Contained Group
              </span>
            </div>
            <div className="m3-comp-group__item">
              <div className="m3-type-title-small">Workspace Scope</div>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                Strict isolation per space
              </p>
            </div>
            <div className="m3-comp-group__item">
              <div className="m3-type-title-small">Delivery Target</div>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                Authenticated MCP agents
              </p>
            </div>
          </aside>
        </div>
      </section>

      {/* 5. Floating Action Region (preview for Canvas R9) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="m3-type-title-large">floating-action-region</h2>
          <span className="m3-type-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Reserved for Canvas (R9)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="m3-surface-floating m3-comp-floating-region">
            <ExpressiveIconButton variant="tonal" label="Select">
              <MousePointer2 className="h-4 w-4" />
            </ExpressiveIconButton>
            <ExpressiveIconButton variant="standard" label="Add Relationship">
              <Network className="h-4 w-4" />
            </ExpressiveIconButton>
            <ExpressiveIconButton variant="standard" label="Sparkles">
              <Sparkles className="h-4 w-4" />
            </ExpressiveIconButton>
          </div>
          <ExpressiveButton size="lg" leadingIcon={<Plus className="h-5 w-5" />}>
            Add Node
          </ExpressiveButton>
        </div>
      </section>
    </div>
  ),
};
