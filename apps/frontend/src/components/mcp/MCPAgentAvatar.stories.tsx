import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import {
  MCPAgentAvatar,
  MCPAgentAvatarGroup,
  MCPAgentProfile,
  MCPAgentStatus,
  normalizeMCPClient,
} from "./index";

const meta = {
  title: "MCP/AgentAvatar",
  component: MCPAgentAvatar,
  tags: ["ai-generated"],
  args: {
    client: normalizeMCPClient({
      id: "claude-01",
      name: "Claude Code",
      version: "1.4.0",
    }),
    size: "lg",
  },
} satisfies Meta<typeof MCPAgentAvatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const KnownCatalogAgent: Story = {
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-slot="mcp-agent-avatar"]');
    await expect(root).toHaveAttribute("data-identity-source", "icon-catalog");
  },
};

export const UnknownFallbackAgent: Story = {
  args: {
    client: normalizeMCPClient({
      id: "custom-harness-99",
      name: "Internal Harness",
      version: "0.3.0",
    }),
  },
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-slot="mcp-agent-avatar"]');
    await expect(root).toHaveAttribute("data-identity-source", "fallback");
    const fallbackSvg = canvasElement.querySelector('[data-slot="mini-agent-avatar"]');
    await expect(fallbackSvg).not.toBeNull();
  },
};

export const EmptyIdentityFallback: Story = {
  args: {
    client: normalizeMCPClient({ id: "empty-01" }),
  },
  play: async ({ canvasElement }) => {
    const fallbackSvg = canvasElement.querySelector('[data-slot="mini-agent-avatar"]');
    await expect(fallbackSvg).toHaveAttribute("aria-label", "MCP Connection");
  },
};

export const BrokenImageFallsBack: Story = {
  args: {
    client: normalizeMCPClient({
      id: "broken-img-01",
      name: "Broken Icon Client",
      icons: [{ src: "https://invalid.local/does-not-exist.svg" }],
    }),
  },
};

export const ProfilesAndStatuses: Story = {
  render: () => {
    const agents = [
      {
        client: normalizeMCPClient({ id: "a1", name: "Claude Code", version: "1.4.0" }),
        status: "connected" as const,
        activity: "Retrieving backend architecture context",
      },
      {
        client: normalizeMCPClient({ id: "a2", name: "Cursor", version: "0.49" }),
        status: "connecting" as const,
        activity: "Establishing Streamable HTTP session",
      },
      {
        client: normalizeMCPClient({ id: "a3", name: "Private Studio Agent" }),
        status: "disconnected" as const,
        activity: "Last seen 12 minutes ago",
      },
      {
        client: normalizeMCPClient({ id: "a4", name: "Codex", version: "2.0" }),
        status: "error" as const,
        activity: "Credential revoked",
      },
      {
        client: normalizeMCPClient({ id: "a5" }),
        status: "unknown" as const,
      },
    ];

    return (
      <div className="flex max-w-xl flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <MCPAgentStatus status="connected" />
          <MCPAgentStatus status="connecting" />
          <MCPAgentStatus status="disconnected" />
          <MCPAgentStatus status="error" />
          <MCPAgentStatus status="unknown" />
        </div>

        <MCPAgentAvatarGroup agents={agents} max={4} size="md" />

        <div className="space-y-3">
          {agents.map((a) => (
            <MCPAgentProfile
              key={a.client.id}
              client={a.client}
              status={a.status}
              activity={a.activity}
              variant="expanded"
            />
          ))}
        </div>
      </div>
    );
  },
};
