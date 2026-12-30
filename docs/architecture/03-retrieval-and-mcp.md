# 03 — Context Retrieval & MCP Contract Specification

> **Deliverables:** **D** (Context Retrieval Specification) & **E** (MCP Contract Specification)  
> **Baseline:** `feat/backend` (`1a5d0fa`). Current MCP server registers **only** `referenzo_whoami` (`server_mcp_agents.go:411-445`). All retrieval and context tools below are **proposed**, not implemented.

---

## Part D: Context Retrieval, Inheritance & Explanation Specification

### D.1 Four-Concern Separation Rule

`CONFIRMED PRODUCT REQUIREMENT`

| Concern | Question Answered | Can It Expand Another? |
| --- | --- | --- |
| **Authorization** | May this actor access this resource? | Hard boundary — never bypassed. |
| **Inheritance** | Which structural/global rules apply? | Cannot bypass authorization; applies only to authorized resources. |
| **Relevance** | Which permitted nodes help the current task? | Cannot expand authorization; cannot drop `always_inherit` / mandatory constraints. |
| **Verification** | How trustworthy is this node? | Metadata only — does not grant/revoke access or suppress mandatory rules. |

### D.2 Inheritance Policy Categories

Stored per node (`context_nodes.inheritance_policy`) and per `rule` component inside `content_doc`:

| Policy | Behavior |
| --- | --- |
| `always_inherit` | Always included when retrieving any descendant or entry point governed by this node/global context (within authorized scope). Cannot be silently dropped by relevance scoring. |
| `contextual` | Default. Included when task-aware relevance score meets threshold or directly linked by a traversed relationship. |
| `explicit_only` | Included only when the user or agent explicitly references the node ID / slug. |
| `opt_in` | Excluded by default; listed in `opt_in_available` hints so agents can request it explicitly. |
| `excluded` | Excluded from automatic inheritance and task search; still accessible via direct authorized reference if needed for inspection. |

### D.3 Deterministic Conflict Resolution Order

When rules or instructions collide, **never silently override a mandatory constraint**:

1. **Authorization & Safety Boundary** (always wins — unauthorized content is never evaluated or leaked).
2. **Mandatory Constraints** (`always_inherit` + `rule` polarity `must` / `must_not`). Always surfaced in the response.
3. **Explicit User / Caller Instructions** (respected unless conflicting with #1 or #2; when conflicting with #2, **both** are returned with a structured `conflicts[]` entry identifying the conflicting rules and their sources).
4. **Local / Specific Node Rules** (more specific node overrides a softer `contextual` ancestor rule, recording `overrides` metadata).
5. **Directive-Level Rules** (Master Node rules).
6. **Space Global Context Rules** (`context_spaces.global_context_node_id`, when set and `directive.inherit_global_rules = true`).

### D.4 Authorization-First Retrieval Execution Pipeline

> **Security invariant:** Unauthorized resources must **never** influence candidate discovery, relevance scoring, relationship traversal, inheritance evaluation, token budgeting, or agent-visible explanations.

**Phase 1 — Read-only snapshot transaction (`REPEATABLE READ READ ONLY`):**

1. **Authenticate Actor:** Verify canonical `Actor` (`CredentialOK`, non-nil `ID`, `WorkspaceID`).
2. **Resolve Context Space & Verify Access:** Verify `context.retrieve` on target `ContextSpace` and confirm `status = 'active'` (effective archival check).
3. **Resolve Requested Entry Point:** Resolve `directive` (id/slug), `entry_point` (`is_entry_point = true`), `node` (id), or `task_query`; reject archived or unauthorized entry points immediately.
4. **Compute Authorized Resource Scope:** Resolve workspace/space/directive/node grants (`explicit deny` wins) into the actor's accessible filter set *before* querying candidate content.
5. **Restrict Candidate Discovery to Accessible Resources:** Load only `active` (and `deprecated` only if `include_deprecated = true`) resources that pass step 4. Count inaccessible entries encountered along the entry path strictly as opaque `denied_count` without retaining IDs/names/slugs in agent output.
6. **Apply Inheritance & Mandatory Constraints:** Within accessible resources, collect `global_context_node_id` (if `inherit_global_rules = true`), ancestor `always_inherit` rules, and mandatory constraints. Record any tension with caller instructions in `conflicts[]`.
7. **Perform Relationship Traversal Within Authorized Boundaries:** Follow requested `relationship_types` (default 1 hop, max 3) strictly within the same `graph_id` and accessible node set; never traverse through an unauthorized node.
8. **Rank Relevant Candidates:** Score remaining accessible `contextual` candidates against `task` text, explicit `include_refs`, and summaries.
9. **Apply Token Budgeting:** Deterministic truncation: mandatory constraints and explicit requests are never dropped before contextual candidates. If mandatory constraints alone exceed `token_budget`, return them with `truncated: true`.
10. **Compute Complete Snapshot:** Inside the `REPEATABLE READ READ ONLY` transaction, capture:
    - `snapshot_at` (from `now()` inside the read-only transaction — distinct from audit `created_at`).
    - `space_version`, `graph_version`, `directive_id`/`directive_version`, optional `global_context_node_id`/`global_node_version`.
    - Per-item `node_version` and traversed `via_relationship_id`/`via_relationship_version`.
    - `policy_hash`: SHA-256 of sorted `node_id:inheritance_policy` pairs for evaluated nodes plus `directive.inherit_global_rules` and `directive.default_retrieval_scope`.
    - `snapshot_digest`: SHA-256 of canonical string `space_id:space_version|graph_id:graph_version|directive_id:directive_version|global_node_id:global_node_version|sorted(node_id:node_version)|sorted(rel_id:rel_version)|policy_hash`.

**Phase 2 — Separate durable persistence transaction (short read-write tx after snapshot closes):**

11. **Persist Decision & Items:** Insert `context_retrieval_decisions` (storing Phase 1's `snapshot_at` and Phase 2's `created_at`) + `context_retrieval_items` (IDs, versions, reasons, scores — **never** full node bodies).
    - **Failure behavior:** If the audit write fails, log the error and emit an operational metric; return the retrieval result with `explanation_persisted: false` so callers never mistake an unpersisted explanation for durable audit evidence.

### D.5 Concrete Retrieval Request / Response Example

**Request (`POST /api/v1/workspaces/:wsId/context-spaces/:spaceId/retrieve`):**
```json
{
  "entry_point": { "kind": "entry_point", "slug": "typography" },
  "task": "Build the settings page heading hierarchy and body styles",
  "include_refs": [],
  "traversal": { "include_descendants": true, "max_depth": 2, "relationship_types": ["depends_on", "references"], "max_hops": 1 },
  "include_deprecated": false,
  "token_budget": 4000
}
```

**Response (`200 OK`):**
```json
{
  "data": {
    "retrieval_id": "0195f901-...",
    "explanation_persisted": true,
    "snapshot": {
      "context_space_id": "0195f800-...",
      "space_version": 5,
      "graph_id": "0195f801-...",
      "graph_version": 42,
      "directive_id": "0195f80a-...",
      "directive_version": 3,
      "snapshot_digest": "e3b0c442...",
      "snapshot_at": "2026-12-29T12:40:00Z"
    },
    "entry_point": { "kind": "entry_point", "id": "0195f820-...", "slug": "typography", "name": "Typography" },
    "mandatory_constraints": [
      {
        "node_id": "0195f810-...",
        "node_version": 3,
        "origin": "global_rule",
        "verification_state": "verified",
        "statement": "Maintain WCAG AA contrast ratio (4.5:1) for body text."
      }
    ],
    "items": [
      {
        "node_id": "0195f820-...",
        "node_version": 7,
        "name": "Typography",
        "node_type": "design",
        "verification_state": "verified",
        "provenance_summary": { "origin_types": ["user", "manual_verification"], "last_verified_version": 7 },
        "selection_reason": "entry_point",
        "content_schema_version": 1,
        "content_doc": { "components": [] }
      }
    ],
    "conflicts": [],
    "explanation": {
      "selected": [
        { "node_id": "0195f810-...", "node_version": 3, "reason": "global_rule" },
        { "node_id": "0195f820-...", "node_version": 7, "reason": "entry_point" }
      ],
      "excluded": [
        { "node_id": "0195f899-...", "node_version": 2, "reason": "excluded_policy" }
      ],
      "denied_count": 0,
      "truncated": false
    }
  }
}
```

**Strict privacy invariant:** Agent-facing `explanation.excluded` and `explanation.selected` may **never** contain `node_id`s, titles, slugs, or content of unauthorized resources. Denied resources appear strictly as the integer `denied_count`.

---

## Part E: MCP Contract Specification

### E.1 Verified Current MCP Baseline

`VERIFIED EXISTING BEHAVIOR` (`backend/internal/modules/mcp_agents/server_mcp_agents.go`):
- Transport: Streamable HTTP mounted at `/mcp` (separate from `/api/v1`).
- Auth: `rfz_mcp_*` secret validated via `Service.AuthenticateSecret`; per-session `*mcp.Server` instance; cross-agent `Mcp-Session-Id` hijacking blocked (`403`).
- Active tools: **1** — `referenzo_whoami` (requires `context:read`).
- Observability: `McpRequestEvent` logs method/tool/outcome/duration (separate from `context_retrieval_decisions`).

### E.2 Proposed MCP Tool Catalog

All tools reuse `contextspaces` services (never duplicate authorization or DB logic in `server_mcp_agents.go`). Tool names stay domain-oriented and stable per `.agents/rules/ux-writing.md`.

#### Discovery & Read Tools

| Tool Name | Required Capability | Purpose | Key Inputs |
| --- | --- | --- | --- |
| `referenzo_whoami` *(existing)* | `context:read` | Authenticated identity, workspace, granted scopes. | `{}` |
| `referenzo_list_spaces` | `context_space.read` | List active authorized Context Spaces in workspace. | `{}` |
| `referenzo_list_directives` | `directive.read` | Discover active Directives & reusable entry points in a space. | `{ space_id, include_entry_points?: true }` |
| `referenzo_retrieve_context` | `context.retrieve` | Authorization-first hybrid retrieval with complete snapshot, mandatory constraints, conflicts, provenance, verification, and explanation. | `{ space_id, entry_point?, task?, include_refs?, traversal?, token_budget? }` |
| `referenzo_get_node` | `canvas.read` | Fetch single authorized node's `content_doc`, `content_schema_version`, `node_version`, provenance summary, verification state, and asset refs. | `{ space_id, node_id, include_ancestors?: false, include_revisions?: false }` |
| `referenzo_list_relationships` | `relationship.read` | Inspect incoming/outgoing typed relationships among authorized nodes. | `{ space_id, node_id?, relationship_type?, direction?: "both" }` |
| `referenzo_get_asset` | `asset.read` | Retrieve asset metadata & short-lived authorized download reference. | `{ space_id, asset_id }` |
| `referenzo_get_provenance` | `provenance.read` | Inspect revision-specific source origin & derivation chain for a node. | `{ space_id, node_id, node_version? }` |
| `referenzo_get_verification` | `verification.read` | Inspect current verification state & history for a node. | `{ space_id, node_id }` |
| `referenzo_explain_retrieval` | `retrieval.explain.read` | Retrieve recorded decision explanation for a previous `retrieval_id` (unauthorized IDs omitted). | `{ space_id, retrieval_id }` |

#### Permitted Write & Lifecycle Tools (Approval-Gated Proposals)

> **Resolved policy:** Agent-generated mutations are **approval-gated**. Write tools submit pending rows to `context_change_proposals` (requiring `idempotency_key` and `base_version` for updates/moves/archives) rather than mutating canonical graph state directly. When an authorized human approves a proposal, it becomes canonical content and enters `verification_state = 'needs_review'` (**approval ≠ verification**).

| Tool Name | Required Capability | Proposal Mapping & Guardrails |
| --- | --- | --- |
| `referenzo_propose_create_node` | `canvas.node.create` | `target_kind='node'`, `operation='create'`. Rejects archived space/parent at submission. |
| `referenzo_propose_update_node` | `canvas.node.update` | `target_kind='node'`, `operation='update'`, requires `base_version`. Validates `content_doc` via component registry. |
| `referenzo_propose_move_node` | `canvas.node.move` | `target_kind='node'`, `operation='move'`, requires `base_version`. Rejects Master Nodes, cross-Directive moves, archived destinations, cycles, and depth > 32. |
| `referenzo_propose_create_relationship` | `relationship.create` | `target_kind='relationship'`, `operation='create'`. Intra-graph only; validates the 5 controlled types; rejects self-loops, duplicates, and cycles on `depends_on`/`blocks`. |
| `referenzo_propose_delete_relationship` | `relationship.delete` | `target_kind='relationship'`, `operation='delete'`, requires `base_version`. |
| `referenzo_propose_verification` | `verification.propose` | `target_kind='verification'`, `operation='verify'`, requires `base_version`. Agents **cannot** self-verify; human reviewer decides `verified` / `deprecated`. |
| `referenzo_propose_archive_node` | `canvas.node.archive` | `target_kind='node'`, `operation='archive'`, requires `base_version`. Soft-archive only; **hard delete is never exposed to MCP agents**. |
| `referenzo_get_proposal` | `context.retrieve` | Inspect proposal status (`pending`, `approved`, `rejected`, `cancelled`, `expired`), `applied_entity_id`, `applied_version`, and decision reason. |

### E.3 Standard MCP Error Codes

| Code | Meaning |
| --- | --- |
| `UNAUTHORIZED` | Missing, invalid, expired, or revoked `rfz_mcp_*` credential. |
| `PERMISSION_DENIED` | Actor lacks required scoped capability or hit an explicit `deny` grant. |
| `NOT_FOUND` | Resource does not exist in caller's authorized scope. |
| `ARCHIVED` | Target resource or owning Space/Directive is archived and inaccessible until restored. |
| `VERSION_CONFLICT` | `base_version` mismatch; response includes `current_version`. |
| `VALIDATION_ERROR` | Invalid `content_doc` component schema, `node_type`, `relationship_type`, or cycle/self-loop violation. |
| `CROSS_SPACE_FORBIDDEN` | Attempted reference or relationship across Context Space boundaries. |

### E.4 Separation from `McpRequestEvent` Observatory Traces

- `McpRequestEvent` (`mcp_request_events`) answers: *"When did agent X call tool Y, how long did it take, and did it succeed?"* (operational telemetry, Observatory SSE).
- `context_retrieval_decisions` + `context_retrieval_items` answer: *"Which exact node/directive/graph/space versions were returned for task T, which mandatory rules applied, what was excluded, and why?"* (domain auditability).
- Both correlate via shared `request_id` / `correlation_id` without duplicating payloads.
