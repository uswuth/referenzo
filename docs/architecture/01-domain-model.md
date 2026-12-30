# 01 — Product Domain & Backend Architecture Specification

> **Deliverables:** **A** (Product Domain Specification) & **B** (Backend Architecture Specification)  
> **Baseline:** `feat/backend` (`1a5d0fa`) · PostgreSQL 17 · Modular Monolith (Go / Fiber v3 / GoIOC / GORM)

---

## Part A: Product Domain Specification

### A.1 Core Product Definition

`CONFIRMED PRODUCT REQUIREMENT`

Referenzo is a **visual context and skill-building platform** that enables humans and external AI agents to create, inspect, organize, verify, and reuse structured product knowledge across AI harnesses via MCP. It is not an internal AI agent, a Markdown note app, a harness-specific memory store, or a rigid documentation generator.

### A.2 Canonical Domain Hierarchy & Entities

```text
Workspace (security & membership boundary)
  └── Context Space (isolated knowledge domain; 1:1 with ContextGraph)
        ├── Optional Global Context & Global Rules (hybrid root)
        ├── Context Directives (1..N; first-class reusable entry points)
        │     └── Master Node (1:1 root ContextNode owned by the Directive)
        ├── Context Graph (exactly 1 per Context Space; monotonic graph_version)
        │     ├── Context Nodes (hierarchical tree via parent_id + UUID materialized path)
        │     │     ├── Canonical Content Document (ordered typed components)
        │     │     ├── Entry Point Metadata (optional publishable branch root)
        │     │     ├── Provenance Records (sources, creator, modifiers, derivations)
        │     │     └── Verification State & History (draft / needs_review / verified / deprecated)
        │     └── Context Relationships (typed semantic edges strictly inside the graph)
        ├── Context Assets (independent storage + stable asset IDs referenced by components)
        ├── Scoped Access Grants (agent/collaborator permissions at Space / Directive / Node)
        └── Retrieval Decision Records (evidence-backed explanations; separate from Observatory traces)
```

### A.3 Entity Definitions, Responsibilities & Cardinalities

| Entity | Ownership & Cardinality | Responsibility | Status |
| --- | --- | --- | --- |
| **Workspace** | Top-level org/security boundary. Owns `0..N` Context Spaces, `0..N` members, `0..N` MCP agents. | Billing/membership/tenant isolation. | `VERIFIED EXISTING BEHAVIOR` (`workspaces.Workspace`) |
| **Context Space** | Belongs to `1` Workspace. Owns `1` Context Graph, `0..N` Directives, `0..N` Assets. | Isolated organizational or product domain (e.g., *Referenzo*, *Frontend*, *Design System*). No edges may cross Context Spaces. | `VERIFIED EXISTING BEHAVIOR` (`spaces.ContextSpace`) — missing optional global context pointer & restore |
| **Context Graph** | Belongs to `1` Context Space (`1:1` unique). Owns `0..N` Nodes, `0..N` Relationships. | Container for structural hierarchy, semantic edges, and monotonic `graph_version`. | `VERIFIED EXISTING BEHAVIOR` (`spaces.ContextGraph`) |
| **Context Directive** | Belongs to `1` Context Space. Owns `1` Master Node (`unique`). | First-class domain resource representing a responsibility, skill, or operational domain (e.g., *Frontend*, *Typography*, *API Development*). Holds retrieval policy, inheritance flags, lifecycle, and independent reference identity. | `ARCHITECTURAL RECOMMENDATION` (`IMPLEMENTATION GAP`) |
| **Context Node** | Belongs to `1` Context Graph, `1` Context Space, and optional `directive_id` (`NULL` only for optional global root subtree). `is_master_node = true` iff root of a Directive. | Structured knowledge container holding **one canonical, versioned content document** (`content_doc` + single `content_schema_version` column), hierarchy position, canvas layout (`position_x/y`, `width/height`), optional entry-point designation, verification state, and revision-specific provenance links. | `VERIFIED EXISTING BEHAVIOR` (`nodes.ContextNode`) — needs `directive_id`, `is_master_node`, content doc, versioning, verification, entry point |
| **Context Relationship** | Belongs to `1` Context Graph & `1` Context Space. Connects `source_node_id` → `target_node_id` in the **same graph**. | Typed semantic connection distinct from containment hierarchy (`depends_on`, `blocks`, `implements`, `references`, `related_to`). Cycle prevention applies to `depends_on` and `blocks`. May connect nodes across different Directives inside the same Context Space. *(Derivation lives in `context_provenance_records`.)* | `IMPLEMENTATION GAP` |
| **Context Asset** | Belongs to `1` Context Space. Referenced by `0..N` node content components via stable `asset_id`. | Binary/media/SVG/file artifact with independent storage key, MIME type, checksum, size, and lifecycle. | `IMPLEMENTATION GAP` |
| **Node Revision** | Belongs to `1` Context Node (`1..N`). | Immutable snapshot metadata + content payload at `node_version` for optimistic concurrency, diffing, rollback, verification invalidation, and historical retrieval. | `IMPLEMENTATION GAP` |
| **Provenance Record** | Belongs to `1` Context Node (or specific revision). `1..N` per node. | Tracks source origin (`user`, `agent`, `codebase_import`, `external_doc`, `derived`, `manual_verification`), source URI/ref, commit/checksum, actor identity, and derivation edges. | `IMPLEMENTATION GAP` |
| **Verification Record** | Belongs to `1` Context Node. Append-only history. | Transitions between `draft`, `needs_review`, `verified`, `deprecated` tied to `node_version` and `content_hash`. | `IMPLEMENTATION GAP` |
| **Scoped Grant** | Scopes an `Actor` (agent or collaborator) via **typed nullable composite FK columns** (`space_id`, `directive_id`, `node_id`) with `num_nonnulls = 1`. | Fine-grained capability grants and explicit denies with native PostgreSQL referential integrity (no polymorphic orphans). | `IMPLEMENTATION GAP` |
| **Change Proposal** | Belongs to `1` Workspace / Context Space / Graph. | Approval-gated pending mutation submitted by an agent (or collaborator) with `base_version`, `idempotency_key`, `expires_at`, and audit fields. **Approval ≠ verification.** | `IMPLEMENTATION GAP` |
| **Retrieval Decision Record** | Scoped to Workspace + Context Space + `graph_version` + `agent_id`. | Compact, evidence-backed record of selected nodes, entry point, rules inherited, relationships traversed, exclusions, and auth denials. Never stores full duplicated document bodies. | `IMPLEMENTATION GAP` |

### A.4 Context Space Root & Directive Design (Hybrid Model)

`CONFIRMED PRODUCT REQUIREMENT` + `ARCHITECTURAL RECOMMENDATION`

- **Optional Global Context:** A `ContextSpace` has an optional `global_context_node_id` (nullable `uuid`) pointing to a designated root node inside its `ContextGraph` (or `NULL` when the space has no global context). Creating a Context Space does **not** require a physical global root node.
- **Dedicated `ContextDirective` Entity:** Every Directive MUST be stored in its own `context_directives` table rather than inferred from root `context_nodes`. Reasons:
  1. Directives carry distinct lifecycle (`status`, `archived_at`), retrieval defaults (`default_inheritance_mode`, `retrieval_scope`), publishable reference identity (`slug` unique per space), and access scoping (`directive_id` in permission grants).
  2. Moving, renaming, or reorganizing nodes inside the graph cannot accidentally destroy or disguise Directive identity.
  3. Agents can discover Directives in a single indexed query (`GET /context-spaces/:spaceId/directives`, MCP `list_directives`) without scanning root nodes.
- **Directive ↔ Master Node Invariant:** Creating a Directive atomically creates its `1:1` Master `ContextNode` (`parent_id = NULL`, `graph_id = space.graph.id`). That Master Node cannot be deleted independently of its Directive and cannot be reparented under another node (`ErrMasterNodeCannotReparent`).

### A.5 Hierarchy vs Semantic Relationships

`CONFIRMED PRODUCT REQUIREMENT`

| Dimension | Hierarchy (`context_nodes.parent_id` + `path`) | Semantic Relationship (`context_relationships`) |
| --- | --- | --- |
| Meaning | Structural containment ("belongs inside") | Meaningful association ("depends on", "implements", "references") |
| Topology | Strict forest (trees rooted at Master Nodes or global root), acyclic | Directed labeled multigraph within a single `ContextGraph` |
| Cross-Directive | No (subtree belongs to one Directive root) | **Yes** — allowed inside the same Context Space |
| Cross-Context-Space | **Never** | **Never** (enforced in both service and DB composite FKs) |
| Storage | `parent_id` + immutable UUID `path` + `depth` | Dedicated `context_relationships` rows |

### A.6 Node Composition Architecture (Hybrid Model)

`CONFIRMED PRODUCT REQUIREMENT` + `ARCHITECTURAL RECOMMENDATION`

Each `ContextNode` owns **one canonical, versioned content document** stored in a `JSONB` column (`content_doc`) alongside a **single canonical `content_schema_version` column** (`int`, starts at `1` — not duplicated inside the JSON) and `content_hash` (`text`, SHA-256 hex of canonical JSON):

```json
{
  "components": [
    {
      "id": "0195f8a2-...",
      "type": "rule",
      "order": 0,
      "data": {
        "polarity": "must_not",
        "policy": "always_inherit",
        "statement": "Never silently override mandatory global constraints."
      }
    },
    {
      "id": "0195f8a2-...",
      "type": "markdown",
      "order": 1,
      "data": { "body": "Token scale follows a 1.25 ratio." }
    },
    {
      "id": "0195f8a2-...",
      "type": "image",
      "order": 2,
      "data": { "asset_id": "0195f8b0-...", "alt": "Type ramp preview", "caption": "" }
    }
  ]
}
```

**Design rules:**
- **Single source of truth:** Never store a parallel `description` Markdown copy and `content_doc` JSON copy of the same content. Keep a concise `summary` (`text`, optional plain-text excerpt for listings/search) separate from the canonical document body.
- **Server-owned component registry:** Go package `contextspaces/content/` defines the closed registry of supported component types (`markdown`, `rule`, `typography`, `color_palette`, `image`, `video`, `audio`, `svg`, `animation`, `code`, `reference`) with per-type JSON validation and schema-version upcasters. Users and agents can create/edit/reorder/remove supported components, never introduce arbitrary executable component types.
- **Asset references:** Media/SVG/binary components store only immutable `asset_id` references (plus display metadata like `alt`/`caption`) — never base64 blobs inline inside `content_doc`.
- **Controlled code rendering:** `code` components store `{ language, code, preview_mode }` where `preview_mode` is constrained to an allow-list (`none`, `syntax_highlight`, `sandboxed_preview`).
- **Component identity:** Every component carries a stable UUIDv7 `id` so diffs, provenance pointers, and partial updates stay deterministic across reordering.

### A.7 Hybrid Independent Retrieval Entry Points

`CONFIRMED PRODUCT REQUIREMENT`

- Any node in the graph can be fetched explicitly by `node_id` (if authorized).
- Only **designated** nodes/branches (`is_entry_point = true`, optional unique `entry_point_slug` per Context Space, optional `entry_point_title`/`entry_point_description`) appear as publishable reusable entry points (e.g., *Typography* inside the *Frontend* Directive).
- Every Directive's Master Node is automatically addressable via its Directive slug/ID without forcing every descendant node to become a published skill.
- Moving a designated entry-point node updates its `path`/`depth` while preserving its stable `id` and `entry_point_slug`. Archiving it removes it from active entry-point discovery until restored.

---

## Part B: Backend Architecture Specification

### B.1 Modular Monolith Layout (Extending Existing `contextspaces/`)

`ARCHITECTURAL RECOMMENDATION` — preserve the existing GoIOC/DI, single Fiber app, strictly acyclic dependency pattern documented in [README.md](file:///c:/VScode/referenzo/backend/internal/modules/contextspaces/README.md).

```text
backend/internal/modules/contextspaces/
├── module_contextspaces.go            # AllModels() + delegates RegisterBeans()
├── router_contextspaces.go            # Parent prefix + ActorMiddleware + mounts child routers
├── content/                           # Leaf pure-Go component registry, validator & upcasters
│   ├── registry_content.go
│   ├── validate_content.go
│   └── hash_content.go
├── spaces/                            # ContextSpace, optional global root, 1:1 ContextGraph, restore
├── directives/                        # [NEW] ContextDirective CRUD, Master Node orchestration, lifecycle
├── nodes/                             # ContextNode hierarchy, content_doc, revisions, entry points
├── relationships/                     # [NEW] Typed intra-graph semantic edges, cycle guards
├── assets/                            # [NEW] Asset storage abstraction, metadata, stable refs, ref checks
├── provenance/                        # [NEW] Provenance records & source derivation queries
├── verification/                      # [NEW] Verification state machine & append-only history
├── retrieval/                         # [NEW] Hybrid inheritance + relevance engine + explanation writer
└── access/                            # [NEW] Scoped capability grant/deny storage & resolution adapter
```

**Strict dependency direction (acyclic):**
```text
internal/shared
   ↑
internal/security/{identity,authorization}
   ↑
content
   ↑
spaces ◄── directives
   ↑          ↑
 nodes ───────┤
   ↑          │
relationships, assets, provenance, verification, access
   ↑
retrieval (reads spaces, directives, nodes, relationships, provenance, verification, assets)
   ↑
contextspaces (root facade: module_contextspaces.go + router_contextspaces.go)
   ↑
internal/modules/mcp_agents (registers MCP context tools backed by contextspaces services)
   ↑
internal/app
```

No microservices, no event-sourcing framework, no parallel auth system.

### B.2 Aggregate Boundaries & Transaction Ownership

| Aggregate Root | Owned Inside Same DB Transaction | Lock Strategy |
| --- | --- | --- |
| `ContextSpace` | `ContextGraph` (1:1 creation), `global_context_node_id` pointer update, space archive/restore | Row lock on `context_spaces` (and `context_graphs` when touching graph) |
| `ContextDirective` | `1:1` Master `ContextNode` creation | `lockGraphTx(tx, graphID)` first, then directive row |
| `ContextGraph` mutation boundary | `ContextNode` create/update/move/archive/delete/restore/bulk-positions, `ContextRelationship` create/update/delete, `NodeRevision` append, `BumpGraphVersionTx` | **Canonical lock order:** always `lockGraphTx(tx, graphID)` (`SELECT ... FROM context_graphs WHERE id = $1 FOR UPDATE`) first |
| `ContextAsset` | File metadata row + reference count check before permanent delete | Row lock on `context_assets` |
| `VerificationRecord` | Node's current `verification_state`/`verified_version` + append-only history row | `lockGraphTx(tx, graphID)` then node row |
| `RetrievalDecisionRecord` | Append-only decision + selected/excluded item rows | Single insert transaction **outside** graph lock (read-only snapshot retrieval) |

### B.3 Authorization Architecture & Four-Concern Separation

`CONFIRMED PRODUCT REQUIREMENT` + `SECURITY RISK` remediation

Keep these four concerns strictly orthogonal:
1. **Authorization** (`internal/security/authorization` + `contextspaces/access`): *May this actor perform this capability on this resource?*
2. **Inheritance** (`contextspaces/retrieval`): *Which rules/policies apply structurally?*
3. **Relevance** (`contextspaces/retrieval`): *Which permitted nodes help answer the current task?*
4. **Verification** (`contextspaces/verification`): *How trustworthy is the node's content?*

**Actor types remain exactly three** (`admin`, `agent`, `collaborator`) — no conventional RBAC expansion:

- **`admin`:** Full control strictly inside their authenticated `WorkspaceID` (never nil).
- **`collaborator`:** Human workspace member. **Fix SEC-01 & SEC-02:**
  - Map workspace `viewer` → read-only collaborator capability set (`workspace.read`, `context_space.read`, `directive.read`, `canvas.read`, `relationship.read`, `asset.read`, `provenance.read`, `verification.read`).
  - Map workspace `member` → editor collaborator capability set (adds create/update/move/archive on nodes, relationships, assets; **excludes** `canvas.node.hard_delete`, `context_space.archive`, `context_space.restore`, `directive.archive`, `directive.manage`, `permissions.manage`, `agents.manage`, `credentials.manage`).
- **`agent`:** External MCP client identity. **Zero implicit privileges.** Capabilities resolved strictly from explicit grants scoped to:
  1. `Workspace` (existing `mcp_permissions` coarse scopes or capability grants — **fix SEC-03:** remove raw `"context_space.archive"` from `CapabilitiesFromMcpScopes` unless explicitly approved via a dedicated admin grant).
  2. `ContextSpace` (`context_access_grants` with `scope_type = 'space'`).
  3. `ContextDirective` (`scope_type = 'directive'`).
  4. `ContextNode` (`scope_type = 'node'`).

**Scope resolution rule (explicit deny wins):**
1. Verify `actor.CredentialOK && actor.ID != uuid.Nil` and `actor.WorkspaceID == scope.WorkspaceID`.
2. Verify resource and its owning ancestors (`ContextSpace`, `Directive` if applicable, `ContextNode`) are **not archived** for all normal operations (**fix SEC-05**). Only explicit `restore` / historical audit endpoints may target archived resources.
3. Evaluate grants along the path `Workspace → Space → Directive → Node`:
   - Any matching **explicit `deny`** at any level immediately rejects (`403 Forbidden`).
   - Otherwise, an explicit **`allow`** at a broader scope is inherited by narrower scopes unless overridden by a narrower `deny`.
   - Administrative capabilities (`workspace.*` writes, `permissions.manage`, `agents.manage`, `credentials.manage`, `canvas.node.hard_delete`) are **always denied** to `agent` and `collaborator` regardless of grant rows.

**Distinct capability matrix:**

| Domain | Read | Create | Update | Move | Archive | Restore | Hard Delete |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Context Space | `context_space.read` | `context_space.create` | `context_space.update` | — | `context_space.archive` | `context_space.restore` | Admin only |
| Directive | `directive.read` | `directive.create` | `directive.update` | — | `directive.archive` | `directive.restore` | Admin only |
| Node | `canvas.read` | `canvas.node.create` | `canvas.node.update` | `canvas.node.move` | `canvas.node.archive` | `canvas.node.restore` | `canvas.node.hard_delete` (admin only) |
| Relationship | `relationship.read` | `relationship.create` | `relationship.update` | — | — | — | `relationship.delete` |
| Asset | `asset.read` | `asset.create` | `asset.update` | — | `asset.archive` | `asset.restore` | `asset.delete` (admin only) |
| Provenance | `provenance.read` | `provenance.record` | — | — | — | — | — |
| Verification | `verification.read` | `verification.propose` | `verification.decide` (human/admin only) | — | — | — | — |
| Retrieval / Explanations | `context.retrieve` | — | — | — | — | — | — |
| Explanations (audit) | `retrieval.explain.read` | — | — | — | — | — | — |

### B.4 Standard REST Route Surface (Additions Highlighted)

All mounted under `/api/v1/workspaces/:workspaceId/context-spaces` with `ActorMiddleware(authMW)`:

- **Spaces (existing + additions):**
  - `POST /`, `GET /`, `GET /:spaceId`, `PATCH /:spaceId`, `DELETE /:spaceId` *(existing)*
  - `POST /:spaceId/restore` *(new)*
  - `PUT /:spaceId/global-context` *(new — set/clear optional `global_context_node_id`)*
- **Directives *(new)*:**
  - `POST /:spaceId/directives`, `GET /:spaceId/directives`, `GET /:spaceId/directives/:directiveId`, `PATCH /:spaceId/directives/:directiveId`, `DELETE /:spaceId/directives/:directiveId`, `POST /:spaceId/directives/:directiveId/restore`
- **Nodes (existing + additions):**
  - Existing routes under `/:spaceId/graphs/:graphId/nodes` *(unchanged paths)*
  - `GET /:nodeId/revisions`, `GET /:nodeId/revisions/:version` *(new)*
  - `PUT /:nodeId/entry-point` *(new — toggle/configure reusable entry point)*
  - `GET /:nodeId/provenance`, `POST /:nodeId/provenance` *(new)*
  - `GET /:nodeId/verification`, `POST /:nodeId/verification/propose`, `POST /:nodeId/verification/decide` *(new)*
- **Relationships *(new)*:**
  - `POST /:spaceId/graphs/:graphId/relationships`
  - `GET /:spaceId/graphs/:graphId/relationships`
  - `GET /:spaceId/graphs/:graphId/relationships/:relId`
  - `PATCH /:spaceId/graphs/:graphId/relationships/:relId`
  - `DELETE /:spaceId/graphs/:graphId/relationships/:relId`
- **Assets *(new)*:**
  - `POST /:spaceId/assets`, `GET /:spaceId/assets`, `GET /:spaceId/assets/:assetId`, `DELETE /:spaceId/assets/:assetId`, `POST /:spaceId/assets/:assetId/restore`
- **Retrieval & Explanations *(new)*:**
  - `POST /:spaceId/retrieve`
  - `GET /:spaceId/retrievals`, `GET /:spaceId/retrievals/:retrievalId`
- **Scoped Access Grants *(new)*:**
  - `GET /:spaceId/grants`, `PUT /:spaceId/grants`, `DELETE /:spaceId/grants/:grantId`
