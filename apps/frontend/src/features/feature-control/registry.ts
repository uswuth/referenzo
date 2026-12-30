import type { FeatureId, FeatureMetadata } from "./types";

/**
 * Basic feature metadata registry.
 * Plan entitlements, remote rollout policies, and backend evaluation will plug in
 * behind `useFeature()` later without rewriting product components.
 */
export const FEATURE_REGISTRY: Record<FeatureId, FeatureMetadata> = {
  context_spaces: {
    id: "context_spaces",
    label: "Context Spaces",
    description: "Structured knowledge containers for projects and domains.",
    defaultEnabled: true,
  },
  context_graph: {
    id: "context_graph",
    label: "Context Graph",
    description: "Visual graph of nodes, directives, and relationships.",
    defaultEnabled: true,
  },
  directives: {
    id: "directives",
    label: "Directives",
    description: "Inheritable do/don't rules and overrides.",
    defaultEnabled: true,
  },
  assets: {
    id: "assets",
    label: "Assets",
    description: "Reference files and media attached to nodes.",
    defaultEnabled: true,
  },
  proposals: {
    id: "proposals",
    label: "Proposals",
    description: "Agent-submitted changes awaiting review.",
    defaultEnabled: true,
  },
  verification: {
    id: "verification",
    label: "Verification",
    description: "Human review and validation queue for graph updates.",
    defaultEnabled: true,
  },
  observatory: {
    id: "observatory",
    label: "Observatory",
    description: "Live MCP agent activity and tool-call telemetry.",
    defaultEnabled: true,
  },
  git_integration: {
    id: "git_integration",
    label: "Git Integration",
    description: "Repository sync and branch-aware context workflows.",
    defaultEnabled: false,
  },
  collaboration: {
    id: "collaboration",
    label: "Collaboration",
    description: "Shared team workspaces and real-time review.",
    defaultEnabled: false,
  },
};
