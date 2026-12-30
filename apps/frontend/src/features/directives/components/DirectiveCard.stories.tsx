import type { Meta, StoryObj } from "@storybook/react-vite";
import { DirectiveCard } from "./DirectiveCard";
import type { DirectiveDTO } from "@/types/api/directives";

const baseDirective: DirectiveDTO = {
  id: "11111111-1111-4111-8111-111111111111",
  context_space_id: "22222222-2222-4222-8222-222222222222",
  graph_id: "33333333-3333-4333-8333-333333333333",
  master_node_id: "44444444-4444-4444-8444-444444444444",
  name: "Authentication Standards",
  slug: "auth-standards",
  description:
    "Canonical rules for session cookies, CSRF protection, and deny-first authorization boundaries.",
  icon: "",
  color: "",
  default_retrieval_scope: "branch",
  inherit_global_rules: true,
  sort_order: 0,
  directive_version: 3,
  status: "active",
  created_by: "55555555-5555-4555-8555-555555555555",
  created_by_type: "admin",
  created_at: "2026-12-30T10:00:00Z",
  updated_at: "2026-12-30T12:00:00Z",
};

const meta: Meta<typeof DirectiveCard> = {
  title: "Directives/DirectiveCard",
  component: DirectiveCard,
  args: {
    directive: baseDirective,
    onSelect: () => {},
    onEdit: () => {},
    onArchive: () => {},
    onRestore: () => {},
    onFocusMasterNode: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof DirectiveCard>;

export const Active: Story = {};

export const Selected: Story = {
  args: {
    selected: true,
  },
};

export const Archived: Story = {
  args: {
    directive: {
      ...baseDirective,
      status: "archived",
      archived_at: "2026-12-30T13:00:00Z",
    },
  },
};
