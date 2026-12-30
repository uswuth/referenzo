export const REFERENZO_GITHUB_URL = "https://github.com/uswuth/referenzo";
export const REFERENZO_RELEASES_URL = "https://github.com/uswuth/referenzo/releases";
export const REFERENZO_REPO_LABEL = "uswuth/referenzo";

export const PRODUCT_IDENTITY = {
  name: "Referenzo",
  tagline: "Think in structure. Build with context.",
  category: "Visual Project Context Workspace",
  oneLiner:
    "Referenzo is where you organize what your project knows, define how AI should work with it, and make that context accessible across external AI tools.",
  closingStatement: "Projects are more than files. AI needs more than prompts.",
  uspItems: [
    "Context outlives conversations.",
    "Structure creates shared understanding.",
    "One project, accessible across multiple AI tools.",
    "Humans stay in control of every change.",
  ],
};

export interface ProblemItem {
  num: string;
  title: string;
  summary: string;
}

export const FIVE_PROBLEMS: ProblemItem[] = [
  {
    num: "01",
    title: "Fragmented project knowledge",
    summary:
      "Requirements, diagrams, design references, rules, and decisions live in disconnected tools with no shared structure.",
  },
  {
    num: "02",
    title: "Repeated context loss",
    summary:
      "Every new AI session starts from scratch. You keep re-explaining your project, conventions, and boundaries.",
  },
  {
    num: "03",
    title: "Folders hide relationships",
    summary:
      "Hierarchies show where files sit, not how a screen depends on an API, a rule, or a past decision.",
  },
  {
    num: "04",
    title: "Drift across tools",
    summary:
      "Instructions go stale quickly and different AI assistants end up following conflicting versions of your project.",
  },
  {
    num: "05",
    title: "Unchecked AI changes",
    summary:
      "Letting tools rewrite project memory blindly erodes trust. Useful changes need human review before becoming canon.",
  },
];

export interface DirectiveCategory {
  key: "do" | "dont" | "when" | "how" | "ask" | "refer";
  label: string;
  purpose: string;
  example: string;
}

export const DIRECTIVE_CATEGORIES: DirectiveCategory[] = [
  {
    key: "do",
    label: "Do",
    purpose: "What should be done consistently.",
    example: "Reuse existing workspace tokens and keep new flows aligned with the established pattern.",
  },
  {
    key: "dont",
    label: "Don't",
    purpose: "What must always be avoided.",
    example: "Do not introduce hardcoded colors or override approved project boundaries.",
  },
  {
    key: "when",
    label: "When",
    purpose: "When a particular rule applies.",
    example: "Apply review checkpoints whenever a change affects shared project structure.",
  },
  {
    key: "how",
    label: "How",
    purpose: "How work should be approached.",
    example: "Start from the connected requirement and verify related references before proposing edits.",
  },
  {
    key: "ask",
    label: "Ask",
    purpose: "When clarification or approval is required.",
    example: "Pause and ask before retiring an active directive or restructuring a Context Space.",
  },
  {
    key: "refer",
    label: "Refer",
    purpose: "Which sources and references to consult.",
    example: "Consult the linked design reference, product story, and decision notes for this feature.",
  },
];

export interface ComparisonRow {
  approach: string;
  limitation: string;
  referenzo: string;
}

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    approach: "Documents",
    limitation: "Information sits in isolated pages.",
    referenzo: "Connected project knowledge with clear context.",
  },
  {
    approach: "Folder systems",
    limitation: "Hierarchy only — relationships stay hidden.",
    referenzo: "Visual structure linking nodes and rules together.",
  },
  {
    approach: "AI memory tools",
    limitation: "Focus on recalling snippets from past chats.",
    referenzo: "Structured project context paired with directives.",
  },
  {
    approach: "Prompt libraries",
    limitation: "Instructions float detached from the project.",
    referenzo: "Directives bound directly to project spaces and references.",
  },
  {
    approach: "Single AI agents",
    limitation: "Context gets trapped inside one provider.",
    referenzo: "Portable context shared across external AI clients.",
  },
];

export type FeatureStatus = "Available" | "In Progress" | "Coming Soon";
export type FeatureCategory = "Workspace" | "Context" | "AI Connectivity" | "Trust" | "Assets";

export interface ProductFeature {
  id: string;
  title: string;
  category: FeatureCategory;
  status: FeatureStatus;
  headline: string;
  summary: string;
  outcomes: string[];
  disclosureNote: string;
}

export const PRODUCT_FEATURES: ProductFeature[] = [
  {
    id: "context-spaces",
    title: "Workspaces & Context Spaces",
    category: "Workspace",
    status: "Available",
    headline: "Separate domains without losing clarity.",
    summary:
      "Organize teams in Workspaces and keep each project or domain isolated inside its own independent Context Space.",
    outcomes: [
      "Clear ownership boundaries per team and project",
      "Independent Context Spaces with zero messy cross-space leakage",
      "Role-based access and workspace invitations",
    ],
    disclosureNote: "Core workspace and context-space isolation is available in the platform foundation.",
  },
  {
    id: "context-directives",
    title: "Context Directives",
    category: "Context",
    status: "Available",
    headline: "Define how AI should understand and act.",
    summary:
      "Structure guidance into Do, Don't, When, How, Ask, and Refer rules connected straight to the project material that matters.",
    outcomes: [
      "Consistent instructions across conversations and tools",
      "Archive protection so retired rules stop leaking into active work",
      "Explicit user direction takes priority over inferred loading",
    ],
    disclosureNote: "Directive modeling and archive guards are implemented in the core context engine.",
  },
  {
    id: "graph-model",
    title: "Connected Nodes & Relationships",
    category: "Context",
    status: "Available",
    headline: "Represent real project structure, not flat folders.",
    summary:
      "Capture requirements, references, rules, features, and decisions as connected nodes so context carries its full lineage.",
    outcomes: [
      "Typed relationships showing how parts depend on each other",
      "Structured provenance tracking across project knowledge",
      "Scoped retrieval tailored to the task at hand",
    ],
    disclosureNote: "Graph data and retrieval are live; the interactive visual canvas editor is coming next.",
  },
  {
    id: "controlled-changes",
    title: "Proposal & Review Workflow",
    category: "Trust",
    status: "Available",
    headline: "Keep humans in charge of trusted memory.",
    summary:
      "External AI tools propose context updates instead of overwriting canon silently. Review, approve, or decline every change.",
    outcomes: [
      "Clear separation between reading context and modifying it",
      "Dedicated review queue for pending updates",
      "Tamper-checked proposal integrity before acceptance",
    ],
    disclosureNote: "Approval-oriented proposals and verification queues are live in the core backend.",
  },
  {
    id: "external-ai-connect",
    title: "External AI Client Connectivity",
    category: "AI Connectivity",
    status: "Available",
    headline: "Bring your own AI tools.",
    summary:
      "Connect external AI coding assistants and harnesses via the Model Context Protocol (MCP) without locking knowledge into one vendor.",
    outcomes: [
      "One structured context layer shared across multiple clients",
      "Identity-aware permissions for every connected tool",
      "Scoped read and proposal tools instead of dumping whole repos",
    ],
    disclosureNote: "MCP connectivity and client credential management are active in the current build.",
  },
  {
    id: "client-activity",
    title: "AI Client Activity & Catalog",
    category: "AI Connectivity",
    status: "Available",
    headline: "See which tools connect and what they access.",
    summary:
      "Manage connected AI clients from a curated catalog and observe live activity filtered by authorized Context Spaces.",
    outcomes: [
      "Live visibility into tool usage and connection state",
      "Space-scoped activity filtering for team clarity",
      "Clear separation between registered identity and live sessions",
    ],
    disclosureNote: "Live Observatory activity tracking and the client catalog are implemented today.",
  },
  {
    id: "visual-canvas",
    title: "Interactive Visual Canvas",
    category: "Workspace",
    status: "In Progress",
    headline: "Explore your entire project visually.",
    summary:
      "Zoom, pan, arrange, and inspect Context Spaces and connected nodes directly on a calm full-viewport canvas.",
    outcomes: [
      "Workspace, Context Space, and Node Focus perspectives",
      "Direct visual editing with smooth position persistence",
      "Designed for large interconnected projects",
    ],
    disclosureNote: "Scheduled next on top of the already-built context graph foundation.",
  },
  {
    id: "rich-assets",
    title: "Rich Assets & Visual References",
    category: "Assets",
    status: "In Progress",
    headline: "Context goes far beyond plain text.",
    summary:
      "Attach images, SVGs, motion clips, typography, palettes, code pointers, and external links right beside project rules.",
    outcomes: [
      "Unified home for visual, product, and technical references",
      "Clear distinction between internal and external references",
      "Supports designers, researchers, and engineers alike",
    ],
    disclosureNote: "Asset modeling exists in the backend; expanded visual preview UI is in progress.",
  },
  {
    id: "hosted-cloud",
    title: "Hosted Cloud Sync",
    category: "Workspace",
    status: "Coming Soon",
    headline: "Zero-setup access from anywhere.",
    summary:
      "Managed cloud hosting so teams can open Referenzo in the browser without self-hosting their own server first.",
    outcomes: [
      "Seamless web access across devices",
      "Simple team onboarding and sharing",
      "Designed alongside the local-first desktop experience",
    ],
    disclosureNote: "Planned after the visual canvas milestone is complete.",
  },
  {
    id: "team-enterprise",
    title: "Team Billing & Enterprise SSO",
    category: "Trust",
    status: "Coming Soon",
    headline: "Ready for larger organizations.",
    summary:
      "Usage visibility, workspace plans, and enterprise identity integrations once the core product reaches general availability.",
    outcomes: [
      "Predictable team management and access governance",
      "Organization-ready sign-in controls",
      "No invented pricing until plans launch",
    ],
    disclosureNote: "Deferred until core product workflows ship.",
  },
];

export interface DownloadPlatform {
  id: "windows" | "macos" | "linux" | "web" | "source";
  name: string;
  subtitle: string;
  availability: "Build from Source" | "Preview Web" | "Coming Soon";
  requirements: string;
  actionLabel: string;
  href: string;
  external: boolean;
  steps: string;
}

export const DOWNLOAD_PLATFORMS: DownloadPlatform[] = [
  {
    id: "windows",
    name: "Windows",
    subtitle: "Desktop app powered by native WebView2 shell",
    availability: "Build from Source",
    requirements: "Windows 10/11 (64-bit) · WebView2 Runtime",
    actionLabel: "View Source & Releases",
    href: REFERENZO_RELEASES_URL,
    external: true,
    steps: "Prebuilt signed installers are coming soon. You can compile the desktop shell directly from GitHub today.",
  },
  {
    id: "macos",
    name: "macOS",
    subtitle: "Apple Silicon & Intel desktop build target",
    availability: "Coming Soon",
    requirements: "macOS 13+ · Universal binary planned",
    actionLabel: "Track on GitHub",
    href: REFERENZO_GITHUB_URL,
    external: true,
    steps: "macOS packaging and notarization are planned after the Windows desktop baseline stabilizes.",
  },
  {
    id: "linux",
    name: "Linux",
    subtitle: "Portable desktop package target",
    availability: "Coming Soon",
    requirements: "Ubuntu 22.04+ / modern Wayland & X11",
    actionLabel: "Track on GitHub",
    href: REFERENZO_GITHUB_URL,
    external: true,
    steps: "AppImage and distro packages are scheduled alongside our desktop release pipeline.",
  },
  {
    id: "web",
    name: "Web App",
    subtitle: "Browser workspace for connected teams",
    availability: "Preview Web",
    requirements: "Modern Chromium, Safari, or Firefox",
    actionLabel: "Open Workspace",
    href: "/app",
    external: false,
    steps: "Launch the local web workspace right now inside this environment.",
  },
  {
    id: "source",
    name: "GitHub Repository",
    subtitle: "Inspect the codebase, contribute, or self-host",
    availability: "Build from Source",
    requirements: "Open source collaboration on GitHub",
    actionLabel: "Open uswuth/referenzo",
    href: REFERENZO_GITHUB_URL,
    external: true,
    steps: "Clone the repository, explore documentation, and follow milestone updates in real time.",
  },
];

export interface DocSection {
  id: string;
  label: string;
  title: string;
  intro: string;
  points: string[];
  callout?: string;
}

export const DOC_SECTIONS: DocSection[] = [
  {
    id: "getting-started",
    label: "Getting Started",
    title: "Welcome to Referenzo",
    intro:
      "Referenzo helps you move from scattered notes and repeated AI prompts to a structured project context workspace that external tools can actually understand.",
    points: [
      "Create a Workspace for your team or personal project.",
      "Add one or more independent Context Spaces to separate distinct domains.",
      "Capture key nodes (requirements, rules, references, decisions) and connect how they relate.",
      "Author Context Directives so AI tools know what to do, avoid, ask, and consult.",
    ],
    callout: "Referenzo is not a chatbot or code editor — it is the context layer that makes every external AI tool smarter about your project.",
  },
  {
    id: "spaces-and-boundaries",
    label: "Context Spaces",
    title: "Independent Boundaries by Design",
    intro:
      "Context Spaces isolate project knowledge so rules from one initiative never accidentally pollute another.",
    points: [
      "Each Context Space represents a focused domain such as Product, Design, Engineering, or Research.",
      "Context Spaces do not form cross-space relationships — keeping reasoning clean and predictable.",
      "Workspace roles govern who can view, edit, or review context inside each space.",
    ],
  },
  {
    id: "directives-guide",
    label: "Context Directives",
    title: "Writing Effective Context Directives",
    intro:
      "A Context Directive bundles structured behavioral guidance with the references an AI tool needs to execute accurately.",
    points: [
      "Do & Don't — Clear actions to follow and pitfalls to avoid.",
      "When & How — Conditions that trigger a rule and the preferred approach.",
      "Ask — Moments where an AI tool should pause for human confirmation.",
      "Refer — Specific documents, visuals, or linked nodes to consult first.",
    ],
    callout: "Explicit user instructions to follow a directive take precedence over inferred loading, within permission and safety boundaries.",
  },
  {
    id: "external-ai",
    label: "Connecting AI Tools",
    title: "External Client Connectivity (MCP)",
    intro:
      "Referenzo exposes permitted project context through the Model Context Protocol (MCP) so you can keep working inside your favorite AI tools.",
    points: [
      "Register an external AI client in your workspace and grant only the scopes it needs.",
      "Use the Activity view to monitor connected sessions and see which Context Spaces are accessed.",
      "Rotate or revoke client access at any time without rebuilding your project knowledge.",
    ],
  },
  {
    id: "change-control",
    label: "Proposals & Review",
    title: "Controlled Context Changes",
    intro:
      "Reading trusted context and changing trusted context are intentionally separated.",
    points: [
      "When an AI client suggests an update, it enters a proposal review queue instead of overwriting active knowledge.",
      "Reviewers inspect the proposed change and choose to approve or decline.",
      "Only approved updates become part of the canonical project context.",
    ],
  },
  {
    id: "developer-notes",
    label: "Developer Reference",
    title: "Open Source & Self-Hosting",
    intro:
      "For engineers inspecting or running Referenzo locally, the full repository and API contract live on GitHub.",
    points: [
      "Source repository: github.com/uswuth/referenzo",
      "Frontend runtime: React 19 + TypeScript + Vite+ (web and desktop shared shell).",
      "Backend service: Modular Go service with OpenAPI 3.1 contract, SQLite for local dev, and PostgreSQL support.",
      "Desktop shell: Native Wails v3 wrapper targeting Windows first, with macOS and Linux planned.",
    ],
  },
];
