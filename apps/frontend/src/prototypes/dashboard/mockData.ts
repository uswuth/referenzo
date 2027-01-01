/* ==========================================================================
   Dashboard prototype — realistic mock data (Referenzo product vocabulary).
   Prototype-only. Nothing outside src/prototypes may import this file.
   ========================================================================== */

import type { WorkspaceSummary } from "@/types/api/workspaces";

export interface MockSpace {
  id: string;
  name: string;
  short: string;
  description: string;
  directives: number;
  agents: string[];
  updatedLabel: string;
  activeWindow: "today" | "week" | "older";
}

export interface MockTrace {
  id: string;
  method: string;
  agent: string;
  outcome: string;
  ok: boolean;
  durationMs: number;
}

export interface MockMetrics {
  spaces: number;
  directives: number;
  activeAgents: number;
  tracesToday: number;
  uptime: string;
  latencyP50: number;
  latencyP95: number;
}

export interface PrototypeVariantProps {
  displayName: string;
  workspace: WorkspaceSummary | null;
  spaces: MockSpace[];
  traces: MockTrace[];
  metrics: MockMetrics;
}

export const PROTOTYPE_WORKSPACES: WorkspaceSummary[] = [
  {
    id: "ws-atlas",
    name: "Atlas Core",
    slug: "atlas-core",
    description: "Product knowledge & agent directives",
    my_role: "owner",
    created_at: "2025-09-14T09:12:00.000Z",
    updated_at: "2026-12-28T16:40:00.000Z",
  },
  {
    id: "ws-orbit",
    name: "Orbit Labs",
    slug: "orbit-labs",
    description: "Experiments & integrations",
    my_role: "owner",
    created_at: "2025-11-02T14:03:00.000Z",
    updated_at: "2026-12-20T11:02:00.000Z",
  },
  {
    id: "ws-vault",
    name: "Personal Vault",
    slug: "personal-vault",
    description: "Private notes & clippings",
    my_role: "owner",
    created_at: "2025-12-19T18:55:00.000Z",
    updated_at: "2026-12-30T08:15:00.000Z",
  },
];

export const PROTOTYPE_SPACES: MockSpace[] = [
  {
    id: "sp-onboarding",
    name: "MCP Agent Onboarding",
    short: "Onboarding",
    description: "Connect Cline and Claude Code to shared workspace context.",
    directives: 12,
    agents: ["Cline", "Claude Code", "Cursor"],
    updatedLabel: "2h ago",
    activeWindow: "today",
  },
  {
    id: "sp-tokens",
    name: "Design Tokens Reference",
    short: "Tokens",
    description: "Canonical M3 color, shape and motion token documentation.",
    directives: 8,
    agents: ["Cline"],
    updatedLabel: "5h ago",
    activeWindow: "today",
  },
  {
    id: "sp-security",
    name: "Security Directives",
    short: "Security",
    description: "Least-privilege scopes for production agents.",
    directives: 9,
    agents: ["Cline", "Copilot"],
    updatedLabel: "1h ago",
    activeWindow: "today",
  },
  {
    id: "sp-api",
    name: "API Integration Notes",
    short: "API Notes",
    description: "Endpoint contracts and auth flows for the public API.",
    directives: 15,
    agents: ["Copilot", "Windsurf"],
    updatedLabel: "1d ago",
    activeWindow: "week",
  },
  {
    id: "sp-runbook",
    name: "Release Runbook",
    short: "Runbook",
    description: "Deployment checklist and rollback procedure.",
    directives: 21,
    agents: ["Claude Code"],
    updatedLabel: "3d ago",
    activeWindow: "week",
  },
  {
    id: "sp-research",
    name: "User Research Synthesis",
    short: "Research",
    description: "Interview highlights mapped to product bets.",
    directives: 4,
    agents: [],
    updatedLabel: "2w ago",
    activeWindow: "older",
  },
];

export const PROTOTYPE_TRACES: MockTrace[] = [
  { id: "tr-1", method: "tools/call", agent: "Cline", outcome: "200 OK", ok: true, durationMs: 86 },
  { id: "tr-2", method: "resources/list", agent: "Claude Code", outcome: "200 OK", ok: true, durationMs: 41 },
  { id: "tr-3", method: "tools/call", agent: "Cursor", outcome: "429 Rate limited", ok: false, durationMs: 612 },
];

export const PROTOTYPE_METRICS: MockMetrics = {
  spaces: PROTOTYPE_SPACES.length,
  directives: PROTOTYPE_SPACES.reduce((sum, s) => sum + s.directives, 0),
  activeAgents: 5,
  tracesToday: 128,
  uptime: "99.98%",
  latencyP50: 86,
  latencyP95: 214,
};
