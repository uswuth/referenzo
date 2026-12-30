# 05 — Migration Plan, Testing Strategy & Implementation Roadmap

> **Deliverables:** **G** (Migration Plan), **H** (Testing Strategy), **I** (Implementation Roadmap)  
> **Baseline:** `feat/backend` (`1a5d0fa`) · PostgreSQL 17 · No code or migrations executed.

---

## Part G: Migration & Backward-Compatibility Plan

All migrations are **additive-first** PostgreSQL 17 changes run explicitly via `cmd/migrate` against isolated local/test databases first, never auto-run against hosted production/Supabase without verification and backup.

### G.1 Safe Migration Order

1. **Step 1 — Pre-flight integrity checks (read-only SQL):** Verify zero existing rows violate upcoming composite FKs (`context_graphs.workspace_id != context_spaces.workspace_id`, `context_nodes.context_space_id != context_graphs.context_space_id`, dangling `context_nodes.parent_id`).
2. **Step 2 — Add columns, unique keys, composite FKs & `CHECK` constraints on existing tables:**
   - `context_spaces`: `UNIQUE (workspace_id, id)`, `global_context_node_id`, `space_version`, `CHECK` constraints.
   - `context_graphs`: `UNIQUE (context_space_id, id)`, `UNIQUE (workspace_id, context_space_id, id)`, composite FK `(workspace_id, context_space_id)`, `CHECK (graph_version >= 1)`.
   - `context_nodes`: `directive_id`, `is_master_node`, `UNIQUE (graph_id, id)`, `UNIQUE (context_space_id, id)`, `UNIQUE (graph_id, directive_id, id)`, `UNIQUE (graph_id, directive_id, is_master_node, id)`, partial `uq_node_one_master_per_directive`, `summary`, `content_doc`, `content_schema_version`, `content_hash`, `node_version`, `inheritance_policy`, `is_entry_point`, `entry_point_slug`, `verification_state`, `verified_version`, composite FKs, and `CHECK` constraints.
3. **Step 3 — Create all 11 new tables in strict dependency order** *(before any backfill writes)*:
   1. `context_directives` *(plus deferred `fk_dir_master_node` and `context_spaces` global-root composite FK)*
   2. `context_relationships`
   3. `context_node_revisions`
   4. `context_assets`
   5. `context_asset_references`
   6. `context_provenance_records`
   7. `context_verification_records`
   8. `context_access_grants`
   9. `context_retrieval_decisions`
   10. `context_retrieval_items`
   11. `context_change_proposals`
   - Install `enforce_node_directive_invariants()` trigger (`BEFORE INSERT OR UPDATE OR DELETE` on `context_nodes`).
4. **Step 4 — Backfill existing `context_nodes` (idempotent & retry-safe):**
   - For rows `WHERE content_hash = ''`, convert non-empty `description` into a single `markdown` component in `content_doc`, compute SHA-256 `content_hash`, set `node_version = 1`, `verification_state = 'draft'`.
5. **Step 5 — Insert baseline revisions & provenance (idempotent & retry-safe):**
   - Insert `context_node_revisions` (`node_version = 1`, `change_category = 'lifecycle'`) using `ON CONFLICT (node_id, node_version) DO NOTHING`.
   - Insert initial `context_provenance_records` (`origin_type = 'user'` or `'agent'` from `created_by_type`) guarded by `NOT EXISTS`.
6. **Step 6 — Post-backfill validation:** Verify row counts match (`count(context_nodes) = count(context_node_revisions WHERE node_version = 1)`), zero empty `content_hash`, zero FK/CHECK violations, and confirm `context_nodes` root nodes stay valid (no blind auto-conversion to Directives).
7. **Step 7 — Compatibility window & legacy cleanup:**
   - Keep `description` and `metadata` read-only mirrors during one transition release if any client reads them; stop accepting writes into them once API v1 clients adopt `content_doc`.
   - Drop legacy `description`/`metadata` only in a later explicit cleanup migration.
   - Keep `mcp_request_events.project_id` / `mcp_agent_connections.project_id` untouched until Observatory adds `space_id` in its own migration.

### G.2 Rollback Considerations

- Steps 2–4 are additive and backward-compatible with rollback via dropping newly created tables/columns (only before new production data is written).
- Backfills are idempotent (`WHERE content_hash = ''` / `ON CONFLICT DO NOTHING`).
- Any destructive constraint or column removal runs only in a separate post-verification migration.

---

## Part H: Testing Strategy

All backend PostgreSQL tests target `TEST_DATABASE_URL` (`localhost:5432/referenzo_test`) exclusively — never `DATABASE_URL` or Supabase.

| Test Layer | Mandatory Scenarios |
| --- | --- |
| **Unit tests** | `content/` component registry validation, schema upcasting, canonical SHA-256 hashing; `verification` state machine matrix; `retrieval` conflict resolution & token-budget truncation; `access` grant/deny precedence. |
| **Repository / PostgreSQL integration tests** | Composite FK rejection of cross-space/cross-graph `context_relationships`, `context_nodes`, `context_graphs`; `ON DELETE RESTRICT` on referenced assets and Master Nodes; `CHECK` constraint rejections; `REPEATABLE READ` retrieval snapshot consistency. |
| **Authorization & Negative Security Matrix** | `viewer` denied all writes/deletes (**SEC-01**); `collaborator` denied `hard=true` delete & admin capabilities (**SEC-02**); `agent` denied `context_space.archive` & self-verification (**SEC-03**); explicit `deny` overrides inherited `allow` (**SEC-04**); cross-workspace & cross-space isolation on every REST route and MCP tool; revoked agent returns `401` immediately; explanation omits unauthorized node names/slugs. |
| **Lifecycle / Archive tests** | Archived Context Space blocks node/directive/relationship/retrieval/asset ops (**SEC-05**); restoring Space preserves individually archived children; archived node rejects edits/moves/bulk-position updates; `restore` rejects archived parent (`400`) and missing parent (`409`). |
| **Concurrency tests (`-tags postgres`)** | Concurrent edge creation causing a cycle (exactly 1 wins); concurrent edge creation vs node hard-delete; concurrent `BulkUpdatePositions` vs `DeleteSubtree`; concurrent `Update` with same `expected_node_version` (exactly 1 succeeds, other gets `409`); concurrent verification invalidation vs `decide`. |
| **MCP E2E tests** | Every proposed MCP tool over Streamable HTTP: scope enforcement, cross-session hijacking blocked, `referenzo_retrieve_context` snapshot & explanation accuracy, `referenzo_create_node` defaults to `needs_review`, `referenzo_propose_verification` cannot set `verified`. |

---

## Part I: Dependency-Aware Implementation Roadmap

No phase below is started. Implement one phase at a time with full CI verification between phases.

| Phase | Scope | Prerequisites | Key Files / Modules | DB Changes | Out of Scope |
| --- | --- | --- | --- | --- | --- |
| **P0 — Specification Corrections** | *(Current gate)* Resolve database ownership composite FKs, typed access grants, Directive subtree invariants, auth-first retrieval ordering, complete snapshot, change-category verification invalidation, revision-specific provenance, and approval-gated proposal lifecycle. | Architecture review | `docs/architecture/*.md` | None | Any code changes |
| **P1 — Hardening & Security Remediation** | Fix **SEC-01..SEC-06**: `viewer` read-only mapping, restrict `hard=true` to admin, remove `context_space.archive` from `CapabilitiesFromMcpScopes`, enforce effective archive checks across nodes, add `POST /:spaceId/restore`, lock/dedup `BulkUpdatePositions`, reject conflicting `roots_only`+`parent_id`, add composite FKs & `CHECK` constraints on existing tables, apply interim **SEC-04** guard (no implicit workspace write access for agents before P3), sync `contextspaces/README.md`. | P0 approved | `policy_authorization.go`, `spaces/`, `nodes/`, `contextspaces/README.md` | Composite FKs, `CHECK`s, `space_version`, `global_context_node_id` | New submodules, frontend, MCP tools |
| **P2 — Relationships Submodule** | Add `contextspaces/relationships/` (`depends_on`, `blocks`, `implements`, `references`, `related_to`), intra-graph enforcement, cycle checks on `depends_on`/`blocks` under `lockGraphTx`, `relationship.*` capabilities, REST routes, E2E + PG concurrency tests. | P1 complete | `relationships/`, `shared/beans.go`, `module_contextspaces.go`, `router_contextspaces.go`, `policy_authorization.go` | `context_relationships` table | Cross-space links, frontend canvas |
| **P3 — Directives & Scoped Access** | Add `contextspaces/directives/` (1:1 Master Node creation, protect Master Node from reparent/delete, archive/restore) and `contextspaces/access/` (Space/Directive/Node allow/deny grants integrated into `secauthz`). | P1 complete | `directives/`, `access/`, `spaces/`, `nodes/`, `controller_spaces.go` | `context_directives`, `context_access_grants` | UI screens |
| **P4 — Hybrid Node Content, Versioning & Assets** | Add `contextspaces/content/` component registry + validation + hashing, `context_node_revisions`, optimistic concurrency (`expected_node_version`), `is_entry_point` / `entry_point_slug`, and `contextspaces/assets/` with `ON DELETE RESTRICT` reference tracking. | P3 complete | `content/`, `nodes/`, `assets/` | Node columns + backfill, `context_node_revisions`, `context_assets`, `context_asset_references` | Arbitrary custom component plugins |
| **P5 — Provenance & Verification** | Add `contextspaces/provenance/` and `contextspaces/verification/` (state machine, default `needs_review` for agent/import writes, auto-invalidation on `content_hash` change, human-only `verified` decision). | P4 complete | `provenance/`, `verification/`, `nodes/` | `context_provenance_records`, `context_verification_records` | External repo auto-sync daemon |
| **P6 — Retrieval Engine & Explanations** | Add `contextspaces/retrieval/` (hybrid inheritance, task-aware relevance, conflict reporting, `REPEATABLE READ` snapshot, compact `context_retrieval_decisions`/`items` records). | P2, P3, P4, P5 complete | `retrieval/`, `router_contextspaces.go` | `context_retrieval_decisions`, `context_retrieval_items` | Vector DB / external LLM embeddings |
| **P7 — MCP Context Tools** | Register discovery, retrieval, inspection, provenance, verification, and permitted write tools on `McpProtocolServer`, reusing `contextspaces` services. Correlate with Observatory `McpRequestEvent` via `request_id`/`correlation_id`. | P6 complete | `mcp_agents/server_mcp_agents.go`, `mcp_agents/service_mcp_agents.go` | None (reuses existing tables) | Internal AI agent / workflow engine |
| **P8 — Frontend Canvas & Product UI** | Only after P1–P7 backend contracts are stable: update `.agents/rules/product-vocabulary.md` for newly implemented entities (`Directive`, `Asset`, `Relationship`), then build React Flow canvas & inspectors. | P1–P7 stable | `apps/frontend/` | None | — |
