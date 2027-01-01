import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderKanban, Plus } from "lucide-react";
import {
  DashboardHeroActions,
  DialogActions,
  DirectiveCardActions,
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveJumpLink,
  ExpressiveMorphingFAB,
  SpaceCardActions,
} from "./index";

const meta: Meta = {
  title: "R2 Components/Expressive Action Hierarchy",
  parameters: {
    layout: "padded",
  },
};

export default meta;
type Story = StoryObj;

export const JumpLinksAndShapes: Story = {
  render: () => (
    <div className="space-y-8">
      <section className="space-y-3">
        <h3 className="m3-type-title-medium">JumpLink Affordances (hover or focus)</h3>
        <div className="flex flex-wrap items-center gap-8">
          <ExpressiveJumpLink affordance="circle-to-squircle" tone="primary">
            Explore workspace
          </ExpressiveJumpLink>
          <ExpressiveJumpLink affordance="sunburst" tone="primary">
            Open Context Spaces
          </ExpressiveJumpLink>
          <ExpressiveJumpLink affordance="pill" tone="surface">
            View activity
          </ExpressiveJumpLink>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="m3-type-title-medium">Button Silhouettes &amp; Scales</h3>
        <div className="flex flex-wrap items-center gap-4">
          <ExpressiveButton size="xl" shape="pill" variant="filled" leadingIcon={<Plus className="h-5 w-5" />}>
            Oversized Hero CTA
          </ExpressiveButton>
          <ExpressiveButton size="md" shape="squircle" variant="tonal">
            Squircle Tonal
          </ExpressiveButton>
          <ExpressiveButton size="sm" shape="rounded" variant="outlined">
            Rounded Outlined
          </ExpressiveButton>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="m3-type-title-medium">Morphing FAB</h3>
        <div className="flex flex-wrap items-center gap-5">
          <ExpressiveMorphingFAB icon={<Plus className="h-6 w-6" />} label="Add Node" />
          <ExpressiveMorphingFAB
            extended
            tone="secondary"
            icon={<Plus className="h-5 w-5" />}
            label="New Context Space"
          />
          <ExpressiveMorphingFAB
            tone="tertiary"
            icon={<FolderKanban className="h-5 w-5" />}
            label="Open Spaces"
          />
        </div>
      </section>
    </div>
  ),
};

export const ComponentSpecificCompositions: Story = {
  render: () => (
    <div className="grid gap-5 lg:grid-cols-2">
      <ExpressiveCard surface="expressive" radius="expressive" className="flex flex-col justify-between gap-6 p-7">
        <div className="space-y-2">
          <ExpressiveBadge tone="secondary">Dashboard Hero</ExpressiveBadge>
          <h3 className="m3-type-headline-medium text-[var(--md-sys-color-on-primary-container)]">
            Your workspace, in motion.
          </h3>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-primary-container)]/80">
            Oversized primary action anchored by a sunburst + understated JumpLink.
          </p>
        </div>
        <DashboardHeroActions
          primaryLabel="Get started"
          secondaryLabel="Explore spaces"
          onPrimary={() => {}}
          onSecondary={() => {}}
        />
      </ExpressiveCard>

      <ExpressiveCard surface="low" radius="expressive" className="flex flex-col justify-between gap-6 p-7">
        <div className="space-y-2">
          <ExpressiveBadge tone="success">Active</ExpressiveBadge>
          <h3 className="m3-type-title-large">Healthcare Platform</h3>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Dominant pill Open Canvas action + smaller tonal squircle Edit + compact utility button.
          </p>
        </div>
        <SpaceCardActions onOpenCanvas={() => {}} onEdit={() => {}} onMore={() => {}} />
      </ExpressiveCard>

      <ExpressiveCard surface="container" radius="expressive" className="flex flex-col justify-between gap-6 p-7">
        <div className="space-y-2">
          <ExpressiveBadge tone="info">Directive</ExpressiveBadge>
          <h3 className="m3-type-title-large">Authentication Rules</h3>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            JumpLink for Canvas navigation paired with a distinct squircle Edit action.
          </p>
        </div>
        <DirectiveCardActions onOpenCanvas={() => {}} onEdit={() => {}} />
      </ExpressiveCard>

      <ExpressiveCard surface="low" radius="expressive" className="flex flex-col justify-between gap-6 p-7">
        <div className="space-y-2">
          <ExpressiveBadge tone="warning">Dialog</ExpressiveBadge>
          <h3 className="m3-type-title-large">Archive workspace?</h3>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Restrained text cancel balanced by a decisive confirmation action.
          </p>
        </div>
        <DialogActions
          confirmLabel="Archive workspace"
          destructive
          onCancel={() => {}}
          onConfirm={() => {}}
        />
      </ExpressiveCard>
    </div>
  ),
};
