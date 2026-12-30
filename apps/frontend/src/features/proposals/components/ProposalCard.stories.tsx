import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ProposalDTO } from "@/types/api/proposals";
import { ProposalCard } from "./ProposalCard";

const sampleProposal: ProposalDTO = {
  id: "11111111-1111-4111-8111-111111111111",
  workspace_id: "22222222-2222-4222-8222-222222222222",
  context_space_id: "33333333-3333-4333-8333-333333333333",
  graph_id: "44444444-4444-4444-8444-444444444444",
  target_kind: "node",
  target_node_id: "55555555-5555-4555-8555-555555555555",
  operation: "update",
  base_version: 2,
  idempotency_key: "agent-update-001",
  payload: {
    name: "Session Cookie Policy",
    summary: "Enforce SameSite=Lax and Secure flags",
  },
  rationale: "Aligns cookie configuration with OWASP session guidance.",
  status: "pending",
  proposed_by: "66666666-6666-4666-8666-666666666666",
  proposed_by_type: "agent",
  decided_reason: "",
  expires_at: "2027-01-06T10:00:00Z",
  created_at: "2026-12-30T10:00:00Z",
};

const meta: Meta<typeof ProposalCard> = {
  title: "Proposals/ProposalCard",
  component: ProposalCard,
  args: {
    proposal: sampleProposal,
    onSelect: () => {},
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
type Story = StoryObj<typeof ProposalCard>;

export const Pending: Story = {};

export const Approved: Story = {
  args: {
    proposal: {
      ...sampleProposal,
      status: "approved",
      applied_version: 3,
      applied_entity_id: sampleProposal.target_node_id,
    },
  },
};

export const Rejected: Story = {
  args: {
    proposal: {
      ...sampleProposal,
      status: "rejected",
      decided_reason: "Superseded by newer auth ADR.",
    },
  },
};
