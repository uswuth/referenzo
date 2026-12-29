export type Capability = {
  id: string;
  index: string;
  title: string;
  description: string;
  slideKicker: string;
  slideTitle: string;
  slideTitleAccent: string;
  slideDescription: string;
  points: string[];
};

export const CAPABILITIES: Capability[] = [
  {
    id: "structure",
    index: "01",
    title: "Visual structure",
    description:
      "Organize your projects using connected nodes, branches and meaningful relationships.",
    slideKicker: "Visual structure",
    slideTitle: "See the whole",
    slideTitleAccent: "system.",
    slideDescription:
      "Move from scattered notes to a connected map of requirements, architecture and decisions. Every node has a place and a reason.",
    points: [
      "Connected nodes instead of flat lists",
      "Relationships between requirements and architecture",
      "Readable from a single node to the whole space",
    ],
  },
  {
    id: "context",
    index: "02",
    title: "Persistent context",
    description:
      "Keep requirements, architecture, rules and project knowledge in a structured environment.",
    slideKicker: "Persistent context",
    slideTitle: "Keep context",
    slideTitleAccent: "in place.",
    slideDescription:
      "Requirements, rules and decisions stay attached to the work they describe — not buried in a folder or lost in a conversation.",
    points: [
      "Markdown-based source of truth",
      "Rules and constraints attached to the work",
      "Context that outlives the conversation",
    ],
  },
  {
    id: "mcp",
    index: "03",
    title: "AI connectivity",
    description:
      "Connect external AI clients through MCP and let them work with project context.",
    slideKicker: "AI connectivity",
    slideTitle: "Connect through",
    slideTitleAccent: "MCP.",
    slideDescription:
      "External AI clients connect through MCP and receive structured project context instead of starting from zero.",
    points: [
      "One MCP endpoint for external AI clients",
      "Structured project context on demand",
      "No proprietary agent required",
    ],
  },
  {
    id: "control",
    index: "04",
    title: "Controlled changes",
    description:
      "Review proposed changes and maintain control over how project knowledge evolves.",
    slideKicker: "Controlled writes",
    slideTitle: "Stay in",
    slideTitleAccent: "control.",
    slideDescription:
      "Review proposed changes before they become part of your project. Nothing changes without your approval.",
    points: [
      "Changes arrive as proposals",
      "Review before anything is applied",
      "Decline without touching the project",
    ],
  },
];
