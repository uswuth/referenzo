import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import type { ContextSpace } from "@/types/api/contextSpaces";
import { ContextSpaceCard } from "./ContextSpaceCard";

const SAMPLE_SPACE: ContextSpace = {
  id: "11111111-1111-4111-8111-111111111111",
  workspace_id: "22222222-2222-4222-8222-222222222222",
  global_context_node_id: null,
  space_version: 2,
  name: "Core Architecture",
  slug: "core-architecture",
  description: "Canonical domain boundaries, M3 Expressive design standards, and API contracts.",
  icon: "layers",
  color: "primary",
  sort_order: 0,
  status: "active",
  created_by: "33333333-3333-4333-8333-333333333333",
  created_by_type: "admin",
  graph: {
    id: "44444444-4444-4444-8444-444444444444",
    context_space_id: "11111111-1111-4111-8111-111111111111",
    workspace_id: "22222222-2222-4222-8222-222222222222",
    graph_version: 7,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-30T10:00:00Z",
  },
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-30T10:00:00Z",
  archived_at: null,
};

const meta = {
  title: "Product/ContextSpaces/ContextSpaceCard",
  component: ContextSpaceCard,
  tags: ["autodocs"],
  args: {
    space: SAMPLE_SPACE,
    selected: false,
    busy: false,
    onSelect: fn(),
    onEdit: fn(),
    onArchive: fn(),
    onRestore: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ContextSpaceCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Selected: Story = {
  args: {
    selected: true,
  },
};

export const Archived: Story = {
  args: {
    space: {
      ...SAMPLE_SPACE,
      status: "archived",
      archived_at: "2026-12-28T16:00:00Z",
    },
  },
};

export const LongContent: Story = {
  args: {
    space: {
      ...SAMPLE_SPACE,
      name: "Very Long Context Space Title That Must Truncate Cleanly",
      slug: "very-long-context-space-title-for-overflow-testing",
      description:
        "This extended description verifies two-line clamping and container resilience inside flexible grid layouts without overflowing the card frame or pushing actions out of alignment.",
    },
  },
};
