import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { ContextNodeDTO } from "@/types/api/contextNodes";
import { ContextGraphNode } from "./ContextGraphNode";

const SAMPLE_NODE: ContextNodeDTO = {
  id: "11111111-1111-4111-8111-111111111111",
  graph_id: "22222222-2222-4222-8222-222222222222",
  context_space_id: "33333333-3333-4333-8333-333333333333",
  directive_id: "44444444-4444-4444-8444-444444444444",
  is_master_node: false,
  parent_id: null,
  node_type: "rule",
  name: "Use canonical M3 tokens",
  slug: "use-canonical-m3-tokens",
  description: "Product components must consume --md-sys-* semantic roles.",
  summary: "Product components must consume --md-sys-* semantic roles.",
  content_schema_version: 1,
  content_hash: "abc123",
  node_version: 3,
  inheritance_policy: "always_inherit",
  is_entry_point: false,
  entry_point_slug: null,
  verification_state: "verified",
  verified_version: 3,
  position_x: 0,
  position_y: 0,
  sort_order: 0,
  depth: 1,
  path: "/root/rule",
  status: "active",
  created_by: "55555555-5555-4555-8555-555555555555",
  created_by_type: "admin",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-30T10:00:00Z",
};

const baseArgs = {
  id: SAMPLE_NODE.id,
  type: "contextNode" as const,
  data: { node: SAMPLE_NODE, directiveName: "Design System" },
  selected: false,
  isConnectable: true,
  zIndex: 1,
  positionAbsoluteX: 0,
  positionAbsoluteY: 0,
  dragging: false,
  draggable: true,
  selectable: true,
  deletable: false,
};

const meta = {
  title: "Product/ContextGraph/ContextGraphNode",
  component: ContextGraphNode,
  tags: ["autodocs"],
  args: baseArgs,
  decorators: [
    (Story) => (
      <ReactFlowProvider>
        <div className="p-4">
          <Story />
        </div>
      </ReactFlowProvider>
    ),
  ],
} satisfies Meta<typeof ContextGraphNode>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Selected: Story = {
  args: {
    selected: true,
  },
};

export const MasterNode: Story = {
  args: {
    data: {
      node: {
        ...SAMPLE_NODE,
        is_master_node: true,
        name: "Design System Root",
        verification_state: "needs_review",
      },
      directiveName: "Design System",
    },
  },
};

export const ArchivedLongContent: Story = {
  args: {
    data: {
      node: {
        ...SAMPLE_NODE,
        status: "archived",
        verification_state: "draft",
        name: "Legacy Token Migration Notes With A Very Long Node Title",
        summary:
          "Archived node retained for historical context. This summary tests two-line truncation and muted archived presentation.",
      },
      directiveName: "Architecture",
    },
  },
};
