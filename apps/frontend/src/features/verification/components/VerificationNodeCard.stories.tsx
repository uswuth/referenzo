import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  VerificationNodeCard,
  type VerificationNodeItem,
} from "./VerificationNodeCard";

const baseItem: VerificationNodeItem = {
  nodeId: "01950000-0000-7000-8000-000000000001",
  graphId: "01950000-0000-7000-8000-000000000002",
  name: "API Rate-Limiting Policy",
  slug: "api-rate-limiting-policy",
  nodeType: "rule",
  summary: "Defines token-bucket thresholds for public REST and MCP endpoints.",
  directiveName: "Security Baseline",
  isMasterNode: false,
  nodeVersion: 2,
  verifiedVersion: null,
  contentHash: "abc123def456",
  verificationState: "needs_review",
  subtitleDate: "Pending 2h ago",
};

const meta = {
  title: "Features/Verification/VerificationNodeCard",
  component: VerificationNodeCard,
  args: {
    item: baseItem,
    selected: false,
    onSelect: () => {},
  },
} satisfies Meta<typeof VerificationNodeCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NeedsReview: Story = {};

export const StaleAfterEdit: Story = {
  args: {
    item: {
      ...baseItem,
      nodeVersion: 4,
      verifiedVersion: 2,
      verificationState: "needs_review",
    },
    selected: true,
  },
};

export const Verified: Story = {
  args: {
    item: {
      ...baseItem,
      isMasterNode: true,
      nodeVersion: 3,
      verifiedVersion: 3,
      verificationState: "verified",
      subtitleDate: "Verified at v3",
    },
  },
};

export const Deprecated: Story = {
  args: {
    item: {
      ...baseItem,
      verificationState: "deprecated",
      subtitleDate: "Superseded",
    },
  },
};

export const Draft: Story = {
  args: {
    item: {
      ...baseItem,
      nodeVersion: 1,
      verifiedVersion: null,
      verificationState: "draft",
      subtitleDate: "Draft v1",
    },
  },
};
