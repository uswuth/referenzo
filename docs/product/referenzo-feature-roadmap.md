# Referenzo — Product Feature Roadmap

**Document type:** Product Feature Register & Roadmap  
**Product:** Referenzo  
**Purpose:** Maintain a clear record of existing capabilities, features currently being developed, approved upcoming features, and longer-term product direction.

---

## 1. Product Vision

Referenzo is a visual knowledge and context management platform for humans and external AI agents.

It enables users to build, organize, maintain, inspect, and deliver structured knowledge about their projects, products, systems, and workflows. Its central capability is transforming structured project knowledge into relevant, reusable, authorized context that external AI agents can consume through MCP.

Referenzo is not a chatbot, AI agent builder, generic notes application, or project management platform.

---

## 2. Feature Status Definitions

| Status | Meaning |
|---|---|
| **Available** | Implemented and usable. |
| **In Progress** | Currently under active development or has a working implementation awaiting full UX/workflow completion. |
| **Upcoming** | Approved for development but not started. |
| **Planned** | Intended product capability; scope or implementation is not yet committed. |

Product feature status is independent of engineering work package status.

---

## 3. Core Product Features

### A. Workspace & Knowledge Management
*Provide the organizational foundation for project knowledge.*

| Feature | Description | Status |
|---|---|---|
| Workspace Management | Create and manage independent project workspaces. | Available / Foundation |
| Context Spaces | Create isolated knowledge domains within a Workspace. | Available / Foundation |
| Context Directives | Organize knowledge by responsibility or subject area (each Directive owns its own Master Node). | Available / Foundation |
| Context Graph | Maintain one knowledge graph per Context Space. | Available / Foundation |
| Context Nodes | Store structured knowledge, instructions, decisions, constraints and references. | Available / Foundation |
| Node Relationships | Connect knowledge through semantic relationships. | Available / Foundation |
| Graph & Hierarchy Views | Represent the same knowledge through graph and hierarchical views. | Planned |
| Directive-Focused Graph View | Filter the shared Context Graph to focus on one Directive without duplicating data. | Planned |
| Full Context Space Resolution | Aggregate all active Directives and their hierarchies with Space-level metadata (without requiring a separate Space-level Master Node). | Planned |
| Deterministic Context Discovery | Find task-relevant knowledge deterministically from metadata, Directives, tags, relationships, and explicit selection (optional semantic/LLM layers later). | Planned |
| Knowledge Search | Search and discover relevant knowledge across a Context Space. | Planned |
| Knowledge Provenance | Identify the origin and history of knowledge. | Planned |

*Isolation principle: Context Spaces remain independent. Relationships cannot cross Context Space boundaries.*

*Hierarchy note (current pragmatic decision): Each `Context Directive` currently owns its own `Master Node`. Full Context Space resolution aggregates all active Directives and their hierarchies plus Space-level metadata; introducing an optional Space-level root node remains possible later if future requirements justify it.*

### B. Visual Knowledge Editor
*Make structured knowledge understandable and manageable through a visual interface.*

| Feature | Description | Status |
|---|---|---|
| Visual Graph Canvas | Explore and manipulate Context Graphs visually (working implementation; UX completion remains). | In Progress |
| Hierarchical Navigation | Browse Directives, Master Nodes and subordinate nodes. | Planned |
| Node Inspector | Inspect and edit node content and metadata (existing implementation; functional completeness review pending). | In Progress |
| Relationship Editor | Create and manage semantic relationships visually (existing implementation; functional completeness review pending). | In Progress |
| Context Assets | Associate images, documents, code references and other assets with knowledge (existing implementation; full workflow review pending). | In Progress |
| Canvas Layout Controls | Arrange graph structures and improve readability. | Planned |
| Context Visualization | Inspect how knowledge is connected and organized. | Planned |

### C. Context Assembly & Compilation Pipeline
*Transform selected knowledge into a deterministic, reusable context artifact.*

| Feature | Description | Status |
|---|---|---|
| Context Assembly | Select starting knowledge across Directives within one Context Space. | Available (Foundation) |
| Mandatory Context Resolution | Automatically include required Master Nodes and mandatory ancestor rules. | Available (Foundation) |
| Dependency Resolution | Resolve prerequisite knowledge through `depends_on` relationships. | Available (Foundation) |
| Optional Context Selection | Inspect and include optional related knowledge. | Available (Foundation) |
| Blocker Detection | Identify blocking relationships without automatically including their targets. | Available (Foundation) |
| Conflict Detection | Identify contradictory knowledge and rules deterministically. | Available (Foundation) |
| Completeness Validation | Detect dependency overflow and incomplete context. | Available (Foundation) |
| Assembly Preview | Preview resolved context before saving. | Available (Foundation) |
| Canonical Context Snapshot | Save immutable, versioned context snapshots. | Available (Foundation) |
| Snapshot Digest | Generate deterministic SHA-256 snapshot digests over sorted-key canonical JSON (note: full RFC 8785 number/escaping compliance remains deferred before cross-language digest compatibility is required). | Available (Foundation) |
| Context Staleness Detection | Detect changes to nodes, relationships, assets and Directives. | Available (Foundation) |
| Context Token Estimation | Estimate context size using a documented heuristic. | Available (Foundation) |
| Visual Assembly Studio | Visually select, inspect and configure assembled context. | Upcoming |
| Resolved Context Document (IR) | Establish a stable intermediate representation between resolution, compilation, preview and persistence. | Planned / Architecture evaluation |
| Context Compilation Engine | Separate deterministic resolution, canonical serialization and compilation responsibilities. | Planned / Architecture evaluation |
| Context Budget Management | Allocate context budgets while preserving mandatory knowledge. | Planned |
| Semantic Context Suggestions | Suggest potentially relevant knowledge using semantic retrieval. | Planned |

### D. Context Packs
*Make assembled context reusable, addressable and versioned.*

| Feature | Description | Status |
|---|---|---|
| Context Pack Creation | Create named context collections within one Context Space. | Available (Foundation) |
| Pack Configuration | Manage Pack identity, description, mode and selection recipe. | Available (Foundation) |
| Snapshot Mode | Preserve immutable compiled context versions. | Available (Foundation) |
| Live Mode | Resolve current knowledge dynamically from the saved recipe. | Available (Foundation) |
| Pack Version History | Preserve historical snapshot versions. | Available (Foundation) |
| Pack Archive & Restore | Archive Packs while preserving their history and identity. | Available (Foundation) |
| Pack Staleness Information | Inspect whether source knowledge has changed. | Available (Foundation) |
| Context Pack Discovery UI | Browse and manage Packs through the application interface. | Upcoming |
| Pack Comparison | Compare context versions and identify changes. | Planned |
| Pack Sharing | Share authorized Packs across users and collaborators. | Planned |

### E. MCP Agent Integration
*Allow external AI agents to discover and retrieve authorized Referenzo context.*

| Feature | Description | Status |
|---|---|---|
| MCP Server | Provide an external agent integration boundary. | Available / Foundation |
| Agent Identity | Identify and authorize connected agents. | Available / Foundation |
| Agent Observatory | Inspect registered agents and their activity. | Available / Foundation |
| List Context Packs | Allow agents to discover authorized active Context Packs (`referenzo_list_context_packs`), omitting archived or empty-after-filter Packs. | Available (Foundation) |
| Get Context Pack | Retrieve an authorized Agent Delivery Projection (`referenzo_get_context_pack`) for Snapshot and Live modes. | Available (Foundation) |
| Delivery Digest | Generate a deterministic digest over the exact delivered projection. | Available (Foundation) |
| Authorization Filtering | Enforce cross-field filtering so unauthorized IDs, metadata, relationships, blockers, assets, conflicts, and warnings never leak. | Available (Foundation) |
| Delivery Completeness | Communicate `completeness_state` and boolean `filtered` status to agents without leaking exact denied counts. | Available (Foundation) |
| Context Delivery Receipts | Record what context an agent actually received. | Planned |
| Multi-Harness Compatibility | Support external agents across different MCP-compatible environments. | Planned |

*Core principle: MCP agents retrieve knowledge and submit proposals. They do not directly overwrite canonical knowledge.*

### F. Agent Governance & Knowledge Quality
*Preserve human authority over canonical project knowledge.*

| Feature | Description | Status |
|---|---|---|
| Agent Proposals | Allow agents to propose knowledge changes. | Available / Foundation |
| Human Review | Review proposed changes before accepting them. | Available / Foundation |
| Approval Workflow | Accept or reject proposed changes. | Available / Foundation |
| Verification | Independently verify approved knowledge against relevant sources or implementation. | Available / Foundation |
| Proposal Provenance | Track the source of proposed knowledge. | Planned |
| Knowledge Quality Indicators | Communicate whether knowledge is verified, outdated or awaiting review. | Planned |
| Knowledge Drift Detection | Identify potentially outdated project knowledge. | Planned |
| Change Impact Analysis | Identify Packs and dependent knowledge affected by changes. | Planned |

*Approval and verification are separate operations.*

### G. Desktop, Storage & Cloud
*Deliver a local-first application with an optional cloud collaboration layer.*

| Feature | Description | Status |
|---|---|---|
| Desktop Application | Local-first Wails desktop application. | In Progress |
| Local PostgreSQL | Locally managed PostgreSQL database. | In Progress |
| Local Authentication | Local identity and session management. | Available / Foundation |
| Desktop OAuth / PKCE | Browser-based authentication using OAuth and PKCE (foundation implemented; full lifecycle validation pending). | In Progress |
| Local MCP Access | Allow local agents to access authorized local context. | Upcoming |
| Cloud Account | Optional cloud identity and account linking. | Planned |
| Cloud Synchronization | Synchronize local knowledge with hosted storage. | Planned |
| Multi-device Access | Access synchronized workspaces from multiple devices. | Planned |
| Team Collaboration | Shared workspaces, membership and collaborative knowledge management. | Planned |
| Cloud MCP Access | Retrieve synchronized context while the desktop is offline. | Planned |
| Workspace Promotion | Explicitly promote a local Workspace to cloud-primary authority. | Planned |

*Deployment principle: Local functionality must not depend on a hosted service. Paid cloud capabilities extend the local product rather than replace it.*

### H. Product Interface & Experience
*Deliver a coherent, professional knowledge-management application.*

| Feature | Description | Status |
|---|---|---|
| Application Dashboard | Central overview of Workspaces, recent activity and knowledge. | In Progress |
| Context Space Navigation | Navigate knowledge domains and Directives. | In Progress |
| Visual Graph Workspace | Main knowledge editing and exploration environment. | Upcoming |
| Assembly Studio | Dedicated visual Context Assembly experience. | Upcoming |
| Context Pack Management | Create, inspect and manage Context Packs. | Upcoming |
| Agent Management Interface | Configure and inspect connected agents. | In Progress |
| Profile & Preferences | Manage account and application preferences. | Upcoming |
| Asset Library | Manage reusable project assets. | Planned |
| Knowledge Activity History | Inspect meaningful knowledge changes and activity. | Planned |

---

## 4. Frozen Product Architecture & Consumption Modes

### Capability Separation

| Capability | Responsibility |
|---|---|
| **Context Graph** | Stores structured project knowledge inside one isolated graph per Context Space. |
| **Context Assembly** | Resolves selected knowledge deterministically (mandatory ancestors, dependencies, conflicts, completeness). |
| **Context Packs** | Saves reusable, addressable, versioned context selections (Snapshot & Live modes). |
| **Context Discovery** | Finds relevant knowledge for a task (V1 deterministic → V2 optional semantic → V3 optional LLM). |
| **Context Pipeline** | Orchestrates task understanding, discovery, resolution, prioritization, authorization, and delivery. |
| **MCP Gateway** | Exposes authorized context projections and proposal workflows to external agents. |

*Principle: Context Assembly answers "what knowledge belongs in this context?" Context Pipeline answers "what context should this task receive, and how should it be assembled and delivered?" All discovery methods must feed the same resolver and authorization pipeline.*

### Context Consumption Modes

1. **Full Context Space (holistic — planned):** Aggregates all active Directives, their per-Directive Master Nodes and hierarchies, relationships, and Space-level metadata.
2. **Directive-Focused Context (focused — foundation in WP2):** Resolves explicit node/Directive selections with mandatory ancestors and `depends_on` dependencies.
3. **Context Pipeline (task-aware — future):** Discovers, prioritizes within token budget, authorizes, and delivers task-specific context automatically through MCP.

### Context Discovery Policy

- **V1 (Approved baseline):** Deterministic only — metadata, Directive definitions, tags when available, relationships, and explicit selection.
- **V2 (Future, optional):** Semantic retrieval feeding the same resolver and authorization pipeline.
- **V3 (Future, optional):** LLM-assisted candidate discovery feeding the same resolver and authorization pipeline.

---

## 5. Product Principles

1. **Human-owned knowledge:** Humans retain authority over canonical knowledge.
2. **Agent interoperability:** Context must be consumable across MCP-compatible agents and environments.
3. **Context isolation:** A Context Space is an independent knowledge domain.
4. **Deterministic assembly:** Identical inputs and source revisions produce identical canonical outputs.
5. **Progressive relevance:** Deliver useful context rather than indiscriminately dumping the entire graph.
6. **Explicit authorization:** Agents receive only content they are permitted to access.
7. **Inspectable results:** Users must understand why knowledge was included, excluded or flagged.
8. **Immutable history:** Historical Context Pack snapshots remain reproducible, subject to current authorization.
9. **Local-first operation:** Core product functionality must work without cloud dependency.
10. **Controlled agent contributions:** Agent proposals require human governance before becoming canonical.

---

## 6. Roadmap Maintenance Rules

- Track product capabilities, not engineering work packages or coding tasks.
- Move a feature to **Available** only after implementation and validation.
- Move a feature to **In Progress** when active implementation begins or partial implementation exists pending workflow completion.
- Use **Upcoming** for approved development that has not started.
- Keep architecture proposals clearly labeled as evaluation items rather than implemented capabilities.

**Status:** Living product roadmap.
