export type DocStatus = "implemented" | "preview" | "design-contract" | "not-available";

export type DocBlock =
  | { type: "p"; text: string }
  | { type: "h2"; id: string; text: string }
  | { type: "h3"; id: string; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "code"; label: string; language: string; code: string }
  | { type: "note"; title: string; text: string; status?: DocStatus }
  | { type: "table"; columns: string[]; rows: string[][] };

export type DocPage = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  status: DocStatus;
  updated: string;
  blocks: DocBlock[];
};

export type DocCategory = {
  title: string;
  slugs: string[];
};

export const DOC_CATEGORIES: DocCategory[] = [
  { title: "Getting Started", slugs: ["introduction", "installation", "quick-start", "first-project"] },
  { title: "Core Concepts", slugs: ["workspaces", "projects", "nodes", "relationships", "context", "directives"] },
  { title: "Guides", slugs: ["organizing-project-knowledge", "managing-context", "using-project-references", "reviewing-proposed-changes"] },
  { title: "Integrations", slugs: ["mcp-overview", "mcp-configuration", "connecting-ai-clients", "permissions"] },
  { title: "Developer Reference", slugs: ["available-mcp-tools", "api-reference", "data-models"] },
];

const implementedMcpNote = "This describes the MCP contract currently implemented in the Referenzo backend. It is not a promise of additional tools or autonomous behavior.";

export const DOC_PAGES: DocPage[] = [
  {
    slug: "introduction",
    title: "Introduction",
    category: "Getting Started",
    summary: "What Referenzo is, what is implemented today, and how to read this documentation honestly.",
    status: "preview",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Referenzo is a visual workspace for ideas, projects, systems and AI. The product direction is to keep project knowledge structured and make that structure available to people and AI tools through explicit context." },
      { type: "note", title: "Documentation status", status: "preview", text: "This public documentation covers verified backend contracts and clearly labeled design contracts. Features that are not implemented are marked as Design contract or Not available." },
      { type: "h2", id: "what-exists-today", text: "What exists today" },
      { type: "ul", items: [
        "Workspace, identity, and authenticated backend modules.",
        "Context Spaces with a 1:1 Context Graph per space.",
        "Context Nodes with typed records, hierarchy, positions, and move/archive/restore operations.",
        "An authenticated MCP Streamable HTTP endpoint at `/mcp` with one active tool: `referenzo_whoami`.",
        "MCP observability/activity endpoints for registered agents."
      ] },
      { type: "h2", id: "what-is-still-planned", text: "What is still planned" },
      { type: "ul", items: [
        "Relationships as first-class graph edges (beyond parent/child hierarchy).",
        "Context retrieval, inheritance, relevance, and verification engines.",
        "Directives, assets, proposals, provenance/verification lifecycle.",
        "Additional MCP tools, SDKs, public desktop builds, and cloud sync." 
      ] },
    ],
  },
  {
    slug: "installation",
    title: "Installation",
    category: "Getting Started",
    summary: "Current local development setup for the Referenzo source repository.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Public desktop installers are not available yet. The verified installation path today is running the source repository locally." },
      { type: "h2", id: "prerequisites", text: "Prerequisites" },
      { type: "ul", items: ["Go toolchain (see `go.work` / backend module).", "Node.js + pnpm for frontend/site workspaces.", "PostgreSQL for backend runtime (project is configured for PostgreSQL).", "Air/Task are optional developer conveniences if you use the existing repo workflow."] },
      { type: "h2", id: "local-setup", text: "Local setup" },
      { type: "code", label: "Environment", language: "bash", code: "cp .env.example .env\n# Edit .env with local database/auth values" },
      { type: "code", label: "Backend", language: "bash", code: "cd backend\ngo mod tidy\ngo run ./cmd/server" },
      { type: "code", label: "Site", language: "bash", code: "pnpm --dir apps/site install\npnpm --dir apps/site dev" },
      { type: "note", title: "No public build", status: "not-available", text: "Do not treat local source setup as a public desktop release. The Download page lists public build availability separately." },
    ],
  },
  {
    slug: "quick-start",
    title: "Quick Start",
    category: "Getting Started",
    summary: "A minimal, verified path: create a workspace, create a context space, add nodes, connect MCP.",
    status: "preview",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "This quick start describes the currently implemented backend flow. It uses the API/MCP contracts that exist in the repository; it does not assume a finished public desktop UX." },
      { type: "h2", id: "1-create-a-workspace", text: "1. Create a workspace" },
      { type: "p", text: "Workspaces are the top-level ownership boundary. Context spaces and MCP agents belong to a workspace." },
      { type: "code", label: "Create workspace (REST)", language: "http", code: "POST /api/v1/workspaces\nAuthorization: Bearer <access_token>\nContent-Type: application/json\n\n{\n  \"name\": \"Atlas Platform\",\n  \"description\": \"Product and architecture context\"\n}" },
      { type: "h2", id: "2-create-a-context-space", text: "2. Create a context space" },
      { type: "p", text: "A context space owns exactly one context graph. Creating a space creates its graph." },
      { type: "code", label: "Create context space", language: "http", code: "POST /api/v1/workspaces/:workspaceId/context-spaces\nAuthorization: Bearer <access_token>\nContent-Type: application/json\n\n{\n  \"name\": \"Product Knowledge\",\n  \"description\": \"Requirements, decisions, and rules\"\n}" },
      { type: "h2", id: "3-add-nodes", text: "3. Add nodes" },
      { type: "p", text: "Nodes are typed records inside the graph. You can create root nodes and children, then move or position them." },
      { type: "code", label: "Create node", language: "http", code: "POST /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes\nAuthorization: Bearer <access_token>\nContent-Type: application/json\n\n{\n  \"node_type\": \"requirement\",\n  \"name\": \"Auth must support desktop handoff\",\n  \"description\": \"Desktop login uses a transaction approval flow.\"\n}" },
      { type: "h2", id: "4-connect-an-mcp-client", text: "4. Connect an MCP client" },
      { type: "p", text: "Register an MCP agent, grant scopes, then connect with an `rfz_mcp_*` credential to `/mcp`. The current server exposes `referenzo_whoami` for identity verification." },
    ],
  },
  {
    slug: "first-project",
    title: "First Project",
    category: "Getting Started",
    summary: "A recommended first structure for a small project using implemented node types.",
    status: "preview",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Referenzo models project knowledge as structured nodes. The current implementation supports node creation, hierarchy, and graph organization; relationship edges and retrieval policies are design contracts." },
      { type: "h2", id: "suggested-starting-structure", text: "Suggested starting structure" },
      { type: "ol", items: [
        "Create a workspace for the real ownership boundary (personal or team workspace).",
        "Create one context space for the project knowledge graph.",
        "Add a `feature` or `requirement` node for the core outcome.",
        "Add `documentation` nodes for constraints and architecture notes.",
        "Add `rule` nodes for decisions that should stay visible.",
        "Add `reference` nodes for external material or supporting evidence.",
        "Use `design` nodes for UI/UX structure and flows."
      ] },
      { type: "h2", id: "example", text: "Example" },
      { type: "code", label: "Small graph shape", language: "text", code: "Atlas Platform (workspace)\n└── Product Knowledge (context space / graph)\n    ├── requirement: Desktop auth handoff\n    ├── documentation: MCP transport contract\n    ├── rule: No fake public builds\n    ├── design: Public website structure\n    └── reference: Architecture snapshot" },
      { type: "note", title: "Planned next layer", status: "design-contract", text: "Typed relationships (depends_on, implements, constrains, etc.) and context inheritance are specified in architecture docs but are not implemented yet." },
    ],
  },
  {
    slug: "workspaces",
    title: "Workspaces",
    category: "Core Concepts",
    summary: "The implemented top-level container for ownership, members, agents, and context spaces.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "A workspace is the top-level boundary for Referenzo data. Users can create workspaces, list their workspaces, and work inside a workspace context." },
      { type: "h2", id: "implemented-fields", text: "Implemented fields" },
      { type: "table", columns: ["Field", "Type", "Notes"], rows: [
        ["id", "UUID", "Workspace identifier."],
        ["name", "string", "Required, 2–100 chars."],
        ["slug", "string", "Generated/unique workspace slug."],
        ["description", "string", "Optional, up to 500 chars."],
        ["owner_id", "UUID", "Owner user id."],
        ["my_role", "role", "Role for current user in list/get responses."]
      ] },
      { type: "h2", id: "roles", text: "Roles" },
      { type: "ul", items: ["`owner`", "`admin`", "`member`", "`viewer`"] },
      { type: "h2", id: "routes", text: "REST routes" },
      { type: "code", label: "Workspaces", language: "http", code: "GET  /api/v1/workspaces\nPOST /api/v1/workspaces\nGET  /api/v1/workspaces/:id\nGET  /api/v1/workspaces/:id/members\nPOST /api/v1/workspaces/:id/invitations\nPOST /api/v1/workspaces/invitations/accept" },
    ],
  },
  {
    slug: "projects",
    title: "Projects",
    category: "Core Concepts",
    summary: "How project knowledge is represented today, and what “Project” means in the product direction.",
    status: "design-contract",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "The product direction uses “project” as the human-facing unit of work. In the current backend implementation, the concrete implemented container is a Context Space (with a 1:1 Context Graph) inside a Workspace." },
      { type: "note", title: "Current implementation mapping", status: "preview", text: "Today: Workspace → Context Space → Context Graph → Context Nodes. A dedicated first-class `project` entity is not exposed as a separate public backend module in the current implementation." },
      { type: "h2", id: "practical-guidance", text: "Practical guidance" },
      { type: "ul", items: [
        "Use a workspace for ownership and access boundary.",
        "Use a context space for a project/product knowledge area.",
        "Use nodes to represent requirements, documentation, design, rules, references, and features.",
        "Treat “project” in UI copy as the user mental model; treat Context Space/Graph as the current implemented data model."
      ] },
    ],
  },
  {
    slug: "nodes",
    title: "Nodes",
    category: "Core Concepts",
    summary: "Implemented typed graph records: schema, limits, and operations.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Context Nodes are the implemented graph records inside a Context Graph. Each node has a type, name, slug, optional description/metadata, hierarchy position, and canvas coordinates." },
      { type: "h2", id: "node-types", text: "Node types" },
      { type: "ul", items: ["`requirement`", "`documentation`", "`design`", "`rule`", "`reference`", "`feature`"] },
      { type: "h2", id: "key-fields", text: "Key fields" },
      { type: "table", columns: ["Field", "Notes"], rows: [
        ["node_type", "Required. One of the implemented node types."],
        ["name", "Required, 1–160 chars."],
        ["slug", "Optional; normalized; unique within a graph."],
        ["description", "Optional text, up to 4000 chars."],
        ["metadata", "Optional JSON object."],
        ["position_x/position_y", "Canvas coordinates."],
        ["width/height", "Optional positive dimensions."],
        ["parent_id", "Hierarchy parent (null for root)."],
        ["depth/path", "Materialized path metadata; max depth 32."]
      ] },
      { type: "h2", id: "operations", text: "Operations" },
      { type: "code", label: "Node endpoints", language: "http", code: "POST   /.../nodes\nGET    /.../nodes\nGET    /.../nodes/:nodeId\nPATCH  /.../nodes/:nodeId\nDELETE /.../nodes/:nodeId\nPOST   /.../nodes/:nodeId/restore\nPOST   /.../nodes/:nodeId/children\nGET    /.../nodes/:nodeId/children\nGET    /.../nodes/:nodeId/descendants\nGET    /.../nodes/:nodeId/ancestors\nPOST   /.../nodes/:nodeId/move\nPATCH  /.../nodes/positions" },
    ],
  },
  {
    slug: "relationships",
    title: "Relationships",
    category: "Core Concepts",
    summary: "Planned first-class graph edges. Current implementation supports hierarchy only.",
    status: "design-contract",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "The architecture defines typed relationships as first-class graph edges (e.g. depends_on, implements, references, constrains). This is not implemented in the current backend." },
      { type: "note", title: "Not implemented", status: "not-available", text: "There is no public relationship CRUD endpoint and no relationship table in the current implemented context-nodes module. Do not assume relationship queries exist." },
      { type: "h2", id: "what-exists-now", text: "What exists now" },
      { type: "ul", items: ["Parent/child hierarchy (`parent_id`, children/descendants/ancestors endpoints).", "Materialized node path for tree traversal.", "Manual node positioning for visual layout."] },
      { type: "h2", id: "planned-direction", text: "Planned direction" },
      { type: "ul", items: ["Typed directed edges with semantics and policy metadata.", "Traversal and retrieval using relationships.", "Constraint propagation and explanation chains."] },
    ],
  },
  {
    slug: "context",
    title: "Context",
    category: "Core Concepts",
    summary: "How Referenzo treats context today and what the retrieval/verification model will add later.",
    status: "preview",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Context in Referenzo means structured project knowledge that can be inspected and shared deliberately. Today, context is represented by workspace-scoped spaces, graphs, and nodes. The full retrieval/inheritance/verification engine is specified but not implemented." },
      { type: "h2", id: "implemented-today", text: "Implemented today" },
      { type: "ul", items: ["Structured node records with type/name/description/metadata.", "Workspace and context-space boundaries.", "MCP agent identity and scope checks.", "MCP observability for connection/activity events."] },
      { type: "h2", id: "design-contract", text: "Design contract" },
      { type: "ul", items: ["Authorization, inheritance, relevance, and verification as separate concerns.", "Context bundles with explanations and block reasons.", "Scoped retrieval and prompt assembly (planned MCP tools)."] },
    ],
  },
  {
    slug: "directives",
    title: "Directives",
    category: "Core Concepts",
    summary: "Planned rule/constraint layer for human and AI execution.",
    status: "design-contract",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Directives are a planned concept for reusable rules and constraints (do/don’t/always/never/override) that can be attached to contexts and inherited with traceability." },
      { type: "note", title: "Not implemented", status: "not-available", text: "No directive API, storage model, or MCP directive tool is implemented in the current backend. The current `rule` node type can store rule content, but it is not the full directive engine." },
      { type: "h2", id: "planned-capabilities", text: "Planned capabilities" },
      { type: "ul", items: ["Scoped applicability and precedence.", "Conflict detection and explanation.", "Inheritance through graph/context relationships.", "Human/AI-safe context bundle integration."] },
    ],
  },
  {
    slug: "organizing-project-knowledge",
    title: "Organizing Project Knowledge",
    category: "Guides",
    summary: "A practical guide for structuring a context space with current node types.",
    status: "preview",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Start small and make structure explicit. The goal is not to model everything at once; it is to make the project's important knowledge navigable." },
      { type: "h2", id: "recommended-pattern", text: "Recommended pattern" },
      { type: "ol", items: [
        "Create one context space per project or major knowledge area.",
        "Use `requirement` nodes for outcomes and constraints.",
        "Use `documentation` nodes for architecture/operational notes.",
        "Use `rule` nodes for non-negotiable decisions.",
        "Use `reference` nodes for sources and supporting material.",
        "Use `feature` and `design` nodes to connect intent to implementation/UI structure."
      ] },
      { type: "h2", id: "naming", text: "Naming" },
      { type: "ul", items: ["Keep names short and specific.", "Put detail in descriptions/metadata, not in long titles.", "Use slugs consistently when creating nodes programmatically."] },
    ],
  },
  {
    slug: "managing-context",
    title: "Managing Context",
    category: "Guides",
    summary: "How to keep node context useful before advanced retrieval exists.",
    status: "preview",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Until the retrieval engine is implemented, quality comes from clear node boundaries and explicit descriptions." },
      { type: "h2", id: "practice", text: "Practice" },
      { type: "ul", items: [
        "Write descriptions that can stand alone when read by a human or tool.",
        "Use metadata for stable machine-readable attributes.",
        "Avoid duplicating the same rule across many nodes; create a clear `rule` node.",
        "Archive stale nodes instead of silently repurposing them.",
        "Use hierarchy to keep local detail near its parent."
      ] },
      { type: "note", title: "Planned", status: "design-contract", text: "Automated relevance scoring, inheritance, and verification-aware context bundles are not implemented yet." },
    ],
  },
  {
    slug: "using-project-references",
    title: "Using Project References",
    category: "Guides",
    summary: "Use reference nodes and metadata to keep supporting material visible.",
    status: "preview",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Reference nodes are the current implemented way to represent external/supporting material in the graph." },
      { type: "h2", id: "reference-node-shape", text: "Reference node shape" },
      { type: "code", label: "Example", language: "json", code: "{\n  \"node_type\": \"reference\",\n  \"name\": \"MCP Transport Spec\",\n  \"description\": \"Internal transport/reliability notes for /mcp.\",\n  \"metadata\": {\n    \"source\": \"docs/architecture/03-retrieval-and-mcp.md\",\n    \"kind\": \"internal-doc\"\n  }\n}" },
      { type: "h2", id: "good-use", text: "Good use" },
      { type: "ul", items: ["Link design decisions to source docs.", "Keep external URLs in metadata when needed.", "Use references for evidence, not as a substitute for the main requirement/rule."] },
    ],
  },
  {
    slug: "reviewing-proposed-changes",
    title: "Reviewing Proposed Changes",
    category: "Guides",
    summary: "Current reality: proposals are a design contract; human review remains the rule.",
    status: "design-contract",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Referenzo's product direction includes controlled AI/human change proposals. In the current implementation, proposal workflows are not exposed as a finished backend feature." },
      { type: "note", title: "Not implemented", status: "not-available", text: "There is no public proposal submission/review API in the current backend modules. Any UI showing proposal review should be labeled as illustrative unless backed by real data." },
      { type: "h2", id: "current-safe-practice", text: "Current safe practice" },
      { type: "ul", items: [
        "Use MCP read/scoped access only for implemented tools.",
        "Treat write-capable future tools as approval-gated by design.",
        "Review node changes through normal authenticated app/API flows.",
        "Keep auditability by using explicit node updates and observability logs."
      ] },
    ],
  },
  {
    slug: "mcp-overview",
    title: "MCP Overview",
    category: "Integrations",
    summary: "The implemented Referenzo MCP server surface and its boundaries.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Referenzo exposes an authenticated MCP Streamable HTTP endpoint at `/mcp`. The server is mounted separately from `/api/v1` REST routes." },
      { type: "note", title: "Verified contract", status: "implemented", text: implementedMcpNote },
      { type: "h2", id: "current-capabilities", text: "Current capabilities" },
      { type: "ul", items: [
        "Authenticated MCP session over Streamable HTTP.",
        "Credential validation using workspace-bound `rfz_mcp_*` secrets.",
        "One active tool: `referenzo_whoami`.",
        "Scope enforcement (`context:read` required for whoami).",
        "Connection/activity observability."
      ] },
      { type: "h2", id: "not-yet-available", text: "Not yet available" },
      { type: "ul", items: ["Context search/read/write MCP tools.", "Node inspection/write MCP tools.", "Relationship/directive/asset/proposal MCP tools.", "SDK packages."] },
    ],
  },
  {
    slug: "mcp-configuration",
    title: "MCP Configuration",
    category: "Integrations",
    summary: "How to configure an MCP client against the current Referenzo server.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Use the MCP endpoint exposed by the running Referenzo backend. Authenticate with a registered agent credential." },
      { type: "h2", id: "endpoint", text: "Endpoint" },
      { type: "code", label: "Local endpoint", language: "text", code: "http://127.0.0.1:8080/mcp" },
      { type: "h2", id: "headers", text: "Headers" },
      { type: "code", label: "Authentication", language: "http", code: "Authorization: Bearer rfz_mcp_<credential>\n# or\nX-MCP-Token: rfz_mcp_<credential>" },
      { type: "h2", id: "configuration-notes", text: "Configuration notes" },
      { type: "ul", items: [
        "The credential is workspace-bound and scope-bound.",
        "Do not embed credentials in committed files.",
        "The server validates the credential server-side; client-declared identity is not trusted as authorization.",
        "If you rotate/revoke credentials, existing sessions should be treated as invalid."
      ] },
    ],
  },
  {
    slug: "connecting-ai-clients",
    title: "Connecting AI Clients",
    category: "Integrations",
    summary: "Connect an MCP-compatible client and verify identity with whoami.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "Any MCP-compatible client that supports Streamable HTTP can connect if configured with a valid Referenzo MCP credential." },
      { type: "h2", id: "connection-flow", text: "Connection flow" },
      { type: "ol", items: [
        "Create/register an MCP agent in a workspace.",
        "Grant the minimum required scopes.",
        "Copy the credential once when issued (it is not a public API response field to reuse later).",
        "Configure the client to call `/mcp` with `Authorization: Bearer <credential>` or `X-MCP-Token`.",
        "Call `referenzo_whoami` to confirm identity/workspace/scopes."
      ] },
      { type: "h2", id: "expected-whoami-result", text: "Expected whoami result" },
      { type: "code", label: "referenzo_whoami output", language: "json", code: "{\n  \"agent_id\": \"uuid\",\n  \"workspace_id\": \"uuid\",\n  \"owner_user_id\": \"uuid\",\n  \"scopes\": [\"context:read\"],\n  \"session_id\": \"...\",\n  \"transport\": \"http_loopback\",\n  \"client_declared_name\": \"optional\",\n  \"client_declared_version\": \"optional\",\n  \"protocol_version\": \"optional\"\n}" },
    ],
  },
  {
    slug: "permissions",
    title: "Permissions",
    category: "Integrations",
    summary: "MCP scope model currently implemented by Referenzo.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "MCP credentials are scoped. Grant the minimum scopes needed for the client task." },
      { type: "h2", id: "available-scopes", text: "Available scopes" },
      { type: "table", columns: ["Scope", "Status", "Meaning"], rows: [
        ["context:read", "Implemented", "Required for `referenzo_whoami`; intended for read access to context surfaces."],
        ["context:write", "Declared", "Scope exists in validation model; no public context-write MCP tool is currently exposed."],
        ["nodes:inspect", "Declared", "Scope exists in validation model; no node-inspection MCP tool is currently exposed."],
        ["nodes:write", "Declared", "Scope exists in validation model; no node-write MCP tool is currently exposed."],
        ["search:query", "Declared", "Scope exists in validation model; no search MCP tool is currently exposed."],
        ["assets:read", "Declared", "Scope exists in validation model; no asset MCP tool is currently exposed."],
        ["mcp:invoke", "Declared", "Scope exists in validation model; reserved for controlled invocation surfaces."]
      ] },
      { type: "note", title: "Important", status: "preview", text: "A declared scope is not the same as an available tool. The only active MCP tool today is `referenzo_whoami`." },
    ],
  },
  {
    slug: "available-mcp-tools",
    title: "Available MCP Tools",
    category: "Developer Reference",
    summary: "The currently registered MCP tools.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "This page lists MCP tools that are actually registered by the current server implementation." },
      { type: "table", columns: ["Tool", "Scope", "Status", "Description"], rows: [
        ["referenzo_whoami", "context:read", "Implemented", "Returns authenticated agent identity, workspace association, and granted scopes."]
      ] },
      { type: "h2", id: "referenzo_whoami", text: "referenzo_whoami" },
      { type: "ul", items: [
        "No input arguments.",
        "Requires an authenticated MCP session.",
        "Requires `context:read` scope.",
        "Returns JSON text content with identity/session fields."
      ] },
      { type: "note", title: "No other tools", status: "not-available", text: "Context search, node read/write, proposals, assets, and relationship tools are not registered in the current MCP server." },
    ],
  },
  {
    slug: "api-reference",
    title: "API Reference",
    category: "Developer Reference",
    summary: "Verified REST route map from the current backend router modules.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "p", text: "The REST API is mounted under `/api/v1`. The MCP transport is mounted separately at `/mcp`." },
      { type: "h2", id: "health-auth-sessions", text: "Health / Auth / Sessions" },
      { type: "code", label: "Routes", language: "http", code: "GET  /api/v1/health\nPOST /api/v1/auth/register\nPOST /api/v1/auth/login\nPOST /api/v1/auth/refresh\nPOST /api/v1/auth/verify-email\nPOST /api/v1/auth/resend-verification\nPOST /api/v1/auth/forgot-password\nPOST /api/v1/auth/reset-password\nPOST /api/v1/auth/logout\nPOST /api/v1/auth/logout-all\nPOST /api/v1/auth/change-email\nPOST /api/v1/auth/deactivate\nDELETE /api/v1/auth/account\nGET  /api/v1/sessions\nDELETE /api/v1/sessions/:id\nPOST /api/v1/sessions/revoke-all" },
      { type: "h2", id: "profiles-geography-workspaces", text: "Profiles / Geography / Workspaces" },
      { type: "code", label: "Routes", language: "http", code: "GET  /api/v1/profiles/me\nPUT  /api/v1/profiles/me\nPATCH /api/v1/profiles/me\nPUT  /api/v1/profiles/me/address\nPATCH /api/v1/profiles/me/address\nGET  /api/v1/profiles/:id\nGET  /api/v1/geography/countries\nGET  /api/v1/geography/countries/:iso2\nGET  /api/v1/geography/countries/:iso2/states\nGET  /api/v1/geography/states/:stateId/cities\nGET  /api/v1/geography/postal-codes\nGET  /api/v1/geography/timezones\nGET  /api/v1/workspaces\nPOST /api/v1/workspaces\nPOST /api/v1/workspaces/invitations/accept\nGET  /api/v1/workspaces/:id\nGET  /api/v1/workspaces/:id/members\nPOST /api/v1/workspaces/:id/invitations" },
      { type: "h2", id: "mcp-and-context-spaces", text: "MCP / Context spaces" },
      { type: "code", label: "Routes", language: "http", code: "GET  /api/v1/agent-catalog\nGET  /api/v1/agent-catalog/:slug/icon\nGET  /api/v1/workspaces/:workspaceId/agents\nPOST /api/v1/workspaces/:workspaceId/agents\nPOST /api/v1/workspaces/:workspaceId/agents/:agentId/rotate-credential\nPUT  /api/v1/workspaces/:workspaceId/agents/:agentId/permissions\nPOST /api/v1/workspaces/:workspaceId/agents/:agentId/revoke\nGET  /api/v1/workspaces/:workspaceId/agents/:agentId/connections\nGET  /api/v1/workspaces/:workspaceId/agents/:agentId/activity\nGET  /api/v1/workspaces/:workspaceId/agents/:agentId/activity/:eventId\nGET  /api/v1/workspaces/:workspaceId/agents/:agentId/summary\nGET  /api/v1/workspaces/:workspaceId/observatory/activity\nGET  /api/v1/workspaces/:workspaceId/observatory/summary\nGET  /api/v1/workspaces/:workspaceId/observatory/events\nPOST /api/v1/workspaces/:workspaceId/context-spaces\nGET  /api/v1/workspaces/:workspaceId/context-spaces\nGET  /api/v1/workspaces/:workspaceId/context-spaces/:spaceId\nPATCH /api/v1/workspaces/:workspaceId/context-spaces/:spaceId\nDELETE /api/v1/workspaces/:workspaceId/context-spaces/:spaceId" },
      { type: "note", title: "Reference scope", status: "preview", text: "This is a verified route map, not a full request/response schema reference. For field-level details, use Data Models and the backend source contracts." },
    ],
  },
  {
    slug: "data-models",
    title: "Data Models",
    category: "Developer Reference",
    summary: "Key implemented models for workspaces, context spaces, nodes, and MCP agents.",
    status: "implemented",
    updated: "2026-12-29",
    blocks: [
      { type: "h2", id: "workspace", text: "Workspace" },
      { type: "code", label: "Workspace (selected fields)", language: "json", code: "{\n  \"id\": \"uuid\",\n  \"name\": \"string\",\n  \"slug\": \"string\",\n  \"description\": \"string\",\n  \"owner_id\": \"uuid\",\n  \"my_role\": \"owner|admin|member|viewer\"\n}" },
      { type: "h2", id: "context-space-graph", text: "Context Space / Graph" },
      { type: "code", label: "Context space", language: "json", code: "{\n  \"id\": \"uuid\",\n  \"workspace_id\": \"uuid\",\n  \"name\": \"string\",\n  \"slug\": \"string\",\n  \"status\": \"active|archived\",\n  \"graph\": {\n    \"id\": \"uuid\",\n    \"context_space_id\": \"uuid\",\n    \"graph_version\": 1\n  }\n}" },
      { type: "h2", id: "context-node", text: "Context Node" },
      { type: "code", label: "Node (selected fields)", language: "json", code: "{\n  \"id\": \"uuid\",\n  \"graph_id\": \"uuid\",\n  \"node_type\": \"requirement|documentation|design|rule|reference|feature\",\n  \"name\": \"string\",\n  \"slug\": \"string\",\n  \"description\": \"string\",\n  \"metadata\": {},\n  \"parent_id\": \"uuid|null\",\n  \"depth\": 0,\n  \"path\": \"/<root>/<child>\"\n}" },
      { type: "h2", id: "mcp-agent", text: "MCP Agent" },
      { type: "code", label: "Agent (selected fields)", language: "json", code: "{\n  \"id\": \"uuid\",\n  \"workspace_id\": \"uuid\",\n  \"name\": \"string\",\n  \"transport\": \"stdio|http_loopback\",\n  \"status\": \"idle|active|processing|disconnected|error|revoked\",\n  \"scopes\": [\"context:read\", \"context:write\", \"nodes:inspect\", \"nodes:write\", \"search:query\", \"assets:read\", \"mcp:invoke\"]\n}" },
      { type: "note", title: "Planned models", status: "design-contract", text: "Relationships, directives, assets, proposals, provenance/verification records are specified in architecture docs but are not implemented backend models in the current runtime." },
    ],
  },
];

export function getDocBySlug(slug: string): DocPage | undefined {
  return DOC_PAGES.find((p) => p.slug === slug);
}

export function getDocNeighbors(slug: string): { prev?: DocPage; next?: DocPage } {
  const ordered = DOC_CATEGORIES.flatMap((c) => c.slugs);
  const idx = ordered.indexOf(slug);
  if (idx === -1) return {};
  return {
    prev: idx > 0 ? getDocBySlug(ordered[idx - 1]) : undefined,
    next: idx < ordered.length - 1 ? getDocBySlug(ordered[idx + 1]) : undefined,
  };
}

export function docHref(slug: string) {
  return `/docs/${slug}`;
}
