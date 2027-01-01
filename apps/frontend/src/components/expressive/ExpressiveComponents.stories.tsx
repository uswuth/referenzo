import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRight, Building2, Layers, Plus, Settings, Sparkles } from "lucide-react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveEmptyState,
  ExpressiveIconButton,
  ExpressiveMenu,
  ExpressiveMenuItem,
  ExpressiveMenuLabel,
  ExpressiveMenuSeparator,
  ExpressiveTooltip,
} from "./index";

const meta: Meta = {
  title: "R2 Components/M3 Expressive Primitives",
  parameters: {
    layout: "padded",
  },
};

export default meta;
type Story = StoryObj;

export const ButtonsAndBadges: Story = {
  render: () => (
    <div className="space-y-8">
      <section className="space-y-3">
        <h3 className="m3-type-title-medium">Expressive Buttons</h3>
        <div className="flex flex-wrap items-center gap-3">
          <ExpressiveButton variant="filled" leadingIcon={<Plus className="h-4 w-4" />}>
            Create Space
          </ExpressiveButton>
          <ExpressiveButton variant="tonal" trailingIcon={<ArrowRight className="h-4 w-4" />}>
            Open Canvas
          </ExpressiveButton>
          <ExpressiveButton variant="tertiary">Review</ExpressiveButton>
          <ExpressiveButton variant="outlined">Manage</ExpressiveButton>
          <ExpressiveButton variant="text">Learn more</ExpressiveButton>
          <ExpressiveButton variant="danger">Archive</ExpressiveButton>
          <ExpressiveButton disabled>Disabled</ExpressiveButton>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="m3-type-title-medium">Icon Buttons</h3>
        <div className="flex items-center gap-3">
          <ExpressiveIconButton variant="filled" label="Create new">
            <Plus className="h-4 w-4" />
          </ExpressiveIconButton>
          <ExpressiveIconButton variant="tonal" label="Settings">
            <Settings className="h-4 w-4" />
          </ExpressiveIconButton>
          <ExpressiveIconButton variant="outlined" label="Sparkles">
            <Sparkles className="h-4 w-4" />
          </ExpressiveIconButton>
          <ExpressiveIconButton variant="standard" label="Layers">
            <Layers className="h-4 w-4" />
          </ExpressiveIconButton>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="m3-type-title-medium">Semantic Badges</h3>
        <div className="flex flex-wrap items-center gap-2">
          <ExpressiveBadge tone="neutral">Draft</ExpressiveBadge>
          <ExpressiveBadge tone="primary">Active</ExpressiveBadge>
          <ExpressiveBadge tone="secondary">Synced</ExpressiveBadge>
          <ExpressiveBadge tone="tertiary">Beta</ExpressiveBadge>
          <ExpressiveBadge tone="success">Connected</ExpressiveBadge>
          <ExpressiveBadge tone="warning">Pending</ExpressiveBadge>
          <ExpressiveBadge tone="error">Offline</ExpressiveBadge>
          <ExpressiveBadge tone="info">MCP v1</ExpressiveBadge>
        </div>
      </section>
    </div>
  ),
};

export const CardsMenusAndTooltips: Story = {
  render: () => (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-3">
        <ExpressiveCard surface="low" interactive>
          <div className="m3-type-title-medium">Low Container</div>
          <p className="m3-type-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
            Default surface for cards in workspace listings.
          </p>
        </ExpressiveCard>
        <ExpressiveCard surface="container" radius="expressive" interactive>
          <div className="m3-type-title-medium">Expressive Card</div>
          <p className="m3-type-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
            Uses 28px corners for featured overview modules.
          </p>
        </ExpressiveCard>
        <ExpressiveCard surface="expressive" radius="expressive">
          <div className="m3-type-title-medium">Tonal Gradient</div>
          <p className="m3-type-body-small mt-1 opacity-85">
            Reserved for hero headers and featured callouts.
          </p>
        </ExpressiveCard>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <ExpressiveMenu
          trigger={({ toggle, ...aria }) => (
            <ExpressiveButton
              variant="tonal"
              leadingIcon={<Building2 className="h-4 w-4" />}
              onClick={toggle}
              {...aria}
            >
              Workspace Menu
            </ExpressiveButton>
          )}
        >
          {(close) => (
            <>
              <ExpressiveMenuLabel>Switch Workspace</ExpressiveMenuLabel>
              <ExpressiveMenuItem onSelect={close}>Referenzo Core</ExpressiveMenuItem>
              <ExpressiveMenuItem onSelect={close}>Design Research</ExpressiveMenuItem>
              <ExpressiveMenuSeparator />
              <ExpressiveMenuItem icon={<Plus className="h-3.5 w-3.5" />} onSelect={close}>
                Create workspace
              </ExpressiveMenuItem>
            </>
          )}
        </ExpressiveMenu>

        <div className="w-fit">
          <ExpressiveTooltip content="Coming soon" side="top">
            <ExpressiveButton variant="outlined" disabled>
              Community
            </ExpressiveButton>
          </ExpressiveTooltip>
        </div>
      </div>

      <ExpressiveEmptyState
        variant="spaces"
        icon={<Layers className="h-7 w-7" />}
        title="No Context Spaces yet"
        description="Create your first Context Space to organize Directives, Master Nodes, and relationships."
        action={
          <ExpressiveButton leadingIcon={<Plus className="h-4 w-4" />}>
            Create Context Space
          </ExpressiveButton>
        }
      />
    </div>
  ),
};
