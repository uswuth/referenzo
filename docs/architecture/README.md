# Referenzo — Product Domain Architecture & Backend Specification

> **Status:** Specification Only — **Not Implemented**  
> **Baseline:** Branch `feat/backend`, HEAD `1a5d0fa` (`Merge pull request #3 from uswuth/feat/frontend`, includes `6664fcf`)  
> **Database:** PostgreSQL 17 (SQLite removed from production and test paths)  
> **Mode:** Read-only architecture audit and formal specification. Zero production code, schemas, dependencies, or Git history modified.

---

## Document Index

| Document | Deliverables Covered | Primary Focus |
| --- | --- | --- |
| [01-domain-model.md](./01-domain-model.md) | **A** Product Domain Specification, **B** Backend Architecture Specification | Entities, cardinalities, aggregates, Context Space / Directive / Graph / Node / Relationship, hybrid node content, assets, authorization architecture, module boundaries |
| [02-database-design.md](./02-database-design.md) | **C** Database Design Specification | Existing vs proposed PostgreSQL 17 tables, columns, composite FKs, unique/CHECK constraints, indexes, transactions, concurrency |
| [03-retrieval-and-mcp.md](./03-retrieval-and-mcp.md) | **D** Context Retrieval Specification, **E** MCP Contract Specification | Hybrid inheritance, task-aware relevance, entry points, conflict resolution, evidence-backed explanations, snapshot consistency, MCP tool schemas & guardrails |
| [04-provenance-verification-lifecycle.md](./04-provenance-verification-lifecycle.md) | **F** Provenance, Verification & Lifecycle Specification | Provenance tracking, verification state machine (`draft`, `needs_review`, `verified`, `deprecated`), archival recycle-bin model, versioning & consistency |
| [05-migration-testing-roadmap.md](./05-migration-testing-roadmap.md) | **G** Migration Plan, **H** Testing Strategy, **I** Implementation Roadmap | Backfills, compatibility, rollback, negative security test matrix, dependency-aware implementation phases |

---

## Evidence Classification Legend

Every claim in this specification suite uses one of the following explicit labels:

- **`VERIFIED EXISTING BEHAVIOR`** — Directly observed in repository source code, tests, or schema models on `feat/backend` (`1a5d0fa`).
- **`CONFIRMED PRODUCT REQUIREMENT`** — Explicitly mandated by the Referenzo product vision.
- **`ARCHITECTURAL RECOMMENDATION`** — Proposed design decision based on verified baseline and product requirements.
- **`UNRESOLVED PRODUCT DECISION`** — Policy choice requiring explicit approval before implementation.
- **`IMPLEMENTATION GAP`** — Required capability absent or incomplete in the current repository.
- **`SECURITY RISK`** — Verified authorization, isolation, or integrity weakness.

---

## Verified Repository Baseline Summary

| Area | Status | Evidence |
| --- | --- | --- |
| Runtime stack | `VERIFIED EXISTING BEHAVIOR` | Go, Fiber v3, GoIOC/DI (`shared/beans.go`, `internal/app/container.go`), GORM, PostgreSQL 17, Wails desktop shell. |
| Context Space & 1:1 Graph | `VERIFIED EXISTING BEHAVIOR` | `backend/internal/modules/contextspaces/spaces/{model,repository,service,controller,router}_spaces.go`. Atomic `CreateWithGraph`, `uniqueIndex` on `context_graphs.context_space_id`, soft archive via `DELETE /:spaceId`. |
| Context Nodes & Materialized Path | `VERIFIED EXISTING BEHAVIOR` | `backend/internal/modules/contextspaces/nodes/{model,repository,service,controller,router}_nodes.go`. 6 `NodeType`s, UUID materialized paths (`/<root>/<child>/<node>`), `DefaultMaxDepth = 32`, canonical `lockGraphTx` (`SELECT ... FOR UPDATE`). |
| Relationships / Edges | `IMPLEMENTATION GAP` | Zero files, models, tables, routes, or capabilities exist anywhere under `backend/internal/`. |
| Context Directives | `IMPLEMENTATION GAP` | Not modeled in DB, services, API, or MCP. *(Per `.agents/rules/product-vocabulary.md`, do not surface `Directive` or `Asset` in active UI until backed by real models.)* |
| Node Content Composition | `IMPLEMENTATION GAP` | Currently `Description string` + untyped `Metadata shared.JSONMap` (`model_nodes.go:69,77`). No canonical versioned component document or component registry validation. |
| Assets | `IMPLEMENTATION GAP` | No asset storage, model, or stable reference layer exists. |
| Provenance | `IMPLEMENTATION GAP` | Only `CreatedBy` / `CreatedByType` exist (`model_spaces.go:42-43`, `model_nodes.go:79-80`). |
| Verification Lifecycle | `IMPLEMENTATION GAP` | No verification state, history, or actor policy exists. |
| Retrieval & Explanations | `IMPLEMENTATION GAP` | Only CRUD/hierarchy queries (`List`, `ListChildren`, `GetDescendants`, `GetAncestors`). No task-aware retrieval engine, inheritance resolver, or explanation records. |
| MCP Server | `VERIFIED EXISTING BEHAVIOR` | `backend/internal/modules/mcp_agents/server_mcp_agents.go`. Streamable HTTP mounted at `/mcp`, isolated per-session `*mcp.Server`, **only 1 tool registered**: `referenzo_whoami` (requires `context:read`). |
| MCP Observatory | `VERIFIED EXISTING BEHAVIOR` | `McpAgentConnection` & `McpRequestEvent` in `model_mcp_agents.go`. Operational traces only — contains legacy nullable `ProjectID` (`model_mcp_agents.go:137,168`), not `SpaceID`/`DirectiveID`, and is distinct from retrieval explanations. |
| Authorization | `VERIFIED EXISTING BEHAVIOR` | `backend/internal/security/authorization/{model_capability,policy_authorization,service_authorization}.go` + `identity/model_actor.go`. Canonical `ActorType` (`admin`, `agent`, `collaborator`). |

---

## Critical Security Risks Discovered

| ID | Severity | Finding | Evidence |
| --- | --- | --- | --- |
| **SEC-01** | **High** | Workspace `viewer` members receive full collaborator **write/delete** capabilities (`canvas.node.create/update/delete/move`, `canvas.asset.add/remove`) because `ActorFromWorkspaceMembership` maps every non-owner/non-admin active role (`member` and `viewer`) to `DefaultCollaboratorCapabilities()`. | `backend/internal/security/authorization/policy_authorization.go:88-103`, `backend/internal/modules/workspaces/model_workspaces.go:11-16` |
| **SEC-02** | **High** | Collaborators hold `canvas.node.delete`, which authorizes **both** soft archive **and** permanent `?hard=true&cascade=true` subtree deletion. | `policy_authorization.go:20`, `nodes/service_nodes.go:426-445` |
| **SEC-03** | **High** | `CapabilitiesFromMcpScopes` accepts raw granular capability strings including `"context_space.archive"`. Currently blocked at registration/update by `allowedMcpScopes` in `service_mcp_agents.go:72-80`, creating a latent mismatch if another caller invokes `CapabilitiesFromMcpScopes`. | `policy_authorization.go:53`, `service_mcp_agents.go:72-80` |
| **SEC-04** | **Medium** | `ActorMiddleware` never populates `Actor.SpaceID`, so workspace-level agent scopes (`context:read`, `context:write`, `nodes:write`) apply to **every** Context Space in the workspace without space- or directive-level scoping. | `spaces/controller_spaces.go:34-41`, `authorization/service_authorization.go:53-55` |
| **SEC-05** | **Medium** | Archived Context Spaces and archived nodes do not block node mutations (`Create`, `Update`, `Move`, `Restore`, `BulkUpdatePositions`), violating the recycle-bin invariant that archived resources are inaccessible until restored. | `nodes/service_nodes.go:37-45` (`authorizeAndVerifyGraph`), `nodes/repository_nodes.go:220-264,395-451` |
| **SEC-06** | **Medium** | `context_nodes.parent_id`, `context_graphs.workspace_id`, and cross-table `(context_space_id, graph_id)` ownership lack PostgreSQL foreign keys, allowing direct DB writes/deletes to break isolation or orphan nodes. | `spaces/model_spaces.go:52-59`, `nodes/model_nodes.go:59-65`, `audit_remediation_test.go:154` |

---

## Resolved Product Decisions

All six previously open product decisions are now **resolved**:

1. **Relationship taxonomy & cycle policy:** Start with five controlled types — `depends_on`, `blocks`, `implements`, `references`, `related_to`. Enforce cycle prevention for `depends_on` and `blocks`; evaluate other types independently (no global DAG constraint). Derivation lives in `context_provenance_records`, not as a relationship type.
2. **Workspace viewer & permanent deletion:** Workspace `viewer` members are strictly **read-only**. Permanent/hard deletion (`hard=true`) is **admin-only** with explicit authorization (`canvas.node.hard_delete`).
3. **MCP agent writes (approval-gated):** Agent-generated mutations are submitted as **pending proposals** rather than silently applied. Once approved by an authorized human, proposals become canonical content and enter the verification lifecycle (`needs_review`). **Approval ≠ verification:** an approved change is not automatically `verified`.
4. **Effective archival:** Archiving a Context Space or Directive makes all descendants inaccessible through normal operations without rewriting every descendant's `status`. Restoring the parent restores access to descendants that were not independently archived; independently archived descendants stay archived.
5. **Verification granularity:** **Node-level** for initial implementation (tied to `node_version` and `content_hash`).
6. **Mandatory-rule conflicts:** Return a structured `conflicts[]` array containing the conflicting rules and their sources. Never silently discard mandatory constraints or claim a conflict was resolved.

---

## Review-Resolution Matrix (P0 Spec Revisions)

All findings from the formal architecture review have been addressed across `docs/architecture/`:

| Finding | Original Issue | Resolution | Document & Section | Remaining Limitation |
| --- | --- | --- | --- | --- |
| **2.1** | Cross-Context-Space asset, provenance, verification, retrieval & proposal FKs were independent | Added composite FKs enforcing `(workspace_id, context_space_id, graph_id)` and `(context_space_id, node_id)` ownership across all 5 tables | [02-database-design.md](./02-database-design.md) §2–3 | Existing DB rows must pass pre-flight integrity checks before applying FKs |
| **2.2** | `context_access_grants` used polymorphic `(scope_type, scope_id)` with no DB FK | Replaced with typed nullable columns (`space_id`, `directive_id`, `node_id`) + `CHECK (num_nonnulls = 1)` + composite FKs + partial unique indexes | [02-database-design.md](./02-database-design.md) §3.8 | Slightly wider row (3 nullable UUIDs) |
| **2.3** | Directive ownership, Master Node `is_master_node = true` & bidirectional 1:1 invariants | Added `directive_id`, `is_master_node`, `master_node_is_master` (`CHECK = true`), `fk_dir_master_node` referencing `(graph_id, directive_id, is_master_node, id)`, partial `uq_node_one_master_per_directive`, `uq_dir_master_node`, subtree FK, and `enforce_node_directive_invariants()` (`INSERT/UPDATE/DELETE`) trigger | [02-database-design.md](./02-database-design.md) §2.3, §3.1, [04-provenance-verification-lifecycle.md](./04-provenance-verification-lifecycle.md) §4 | PG17 syntax validated in isolated test script; service rejects standalone Master Node archive/restore |
| **2.4** | Authorization filtering ran after relevance/traversal | Reordered pipeline to exact 11-step authorization-first execution; denied resources count only as opaque `denied_count` (no IDs/titles/slugs leaked) | [03-retrieval-and-mcp.md](./03-retrieval-and-mcp.md) §D.4–D.5 | None |
| **2.5** | Retrieval snapshot completeness & missing persisted `snapshot_at` | Added persisted `snapshot_at` (Phase 1 read tx) distinct from `created_at` (Phase 2 audit insert), `space_version`, `graph_version`, `directive_id`/`directive_version`, per-node `node_version`, `via_relationship_version`, and canonical `policy_hash` + `snapshot_digest` formula | [02-database-design.md](./02-database-design.md) §3.9–3.10, [03-retrieval-and-mcp.md](./03-retrieval-and-mcp.md) §D.4–D.5 | None |
| **2.6** | Verification invalidation ambiguity for relationships & entry points | Explicitly defined all 4 categories (`semantic`, `structural`, `presentation`, `lifecycle`); `is_entry_point`/`entry_point_slug`, sibling `sort_order`, and `implements`/`references`/`related_to` edges do **not** invalidate verification | [04-provenance-verification-lifecycle.md](./04-provenance-verification-lifecycle.md) §2.2 | None |
| **2.7** | Source revision provenance FK missing | Added `fk_prov_source_revision` `(context_space_id, source_node_id, source_node_version)` → `context_node_revisions` with PG15+ `ON DELETE SET NULL (source_node_id, source_node_version)` and documented all 3 valid null combinations | [02-database-design.md](./02-database-design.md) §3.6, [04-provenance-verification-lifecycle.md](./04-provenance-verification-lifecycle.md) §1 | Requires PostgreSQL 15+ (repo uses PG 17) |
| **2.8** | Proposal target polymorphic `target_id` & unchecked `(target_kind, operation)` | Replaced `target_id` with typed nullable `target_node_id`, `target_relationship_id`, `target_directive_id` + composite FKs to same `graph_id`, `ck_prop_at_most_one_target`, `ck_prop_kind_op_target`, `idempotency_key`, `expires_at`, `applied_version`, `applied_at` | [02-database-design.md](./02-database-design.md) §3.11, §4, [04-provenance-verification-lifecycle.md](./04-provenance-verification-lifecycle.md) §3 | Approval UI built in P8 |
| **§3** | Migration order inserted backfill before creating tables | Reordered §G.1 so all 11 new tables + trigger are created in dependency order (Step 3) **before** idempotent backfill (Step 4) and baseline revision/provenance inserts (Step 5) + post-backfill validation (Step 6) | [05-migration-testing-roadmap.md](./05-migration-testing-roadmap.md) §G.1 | None |
| **§3** | Table count mismatch (8 vs 11) | Reconciled explicitly to **11** proposed new tables | [02-database-design.md](./02-database-design.md) header & §3, [05-migration-testing-roadmap.md](./05-migration-testing-roadmap.md) §G.1 | None |
| **§3** | Duplicate `content_doc.schema_version` & `content_schema_version` | Removed `schema_version` from JSON; `content_schema_version` column is the single source of truth | [01-domain-model.md](./01-domain-model.md) §A.6, [02-database-design.md](./02-database-design.md) §2.3 | None |
| **§3** | Read-only retrieval tx vs durable audit write | Split into Phase 1 (`REPEATABLE READ READ ONLY`) + Phase 2 (separate short RW tx) with explicit `explanation_persisted` flag | [02-database-design.md](./02-database-design.md) §4, [03-retrieval-and-mcp.md](./03-retrieval-and-mcp.md) §D.4 | Failed audit writes degrade gracefully with metric + `explanation_persisted: false` |
| **§3** | Interim **SEC-04** gap between P1 and P3 | Documented interim restriction before P3 scoped grants land | [05-migration-testing-roadmap.md](./05-migration-testing-roadmap.md) §I | Full per-space/directive grants land in P3 |

---

## Key Architectural Shifts Required vs Prior Phase 3C.3 Assumptions

1. **Add first-class `ContextDirective` entity** instead of treating root nodes as implicit directives.
2. **Separate `ContextSpace` global context from `ContextDirective` roots** using the hybrid model (optional global context & rules per space; mandatory Master Node per Directive).
3. **Replace untyped `Description` + `Metadata` with a canonical versioned content document** (`document_schema_version`, ordered typed components from a server-owned registry) plus first-class `ContextAsset` records.
4. **Introduce hybrid retrieval entry points** (`is_entry_point`, `entry_point_slug`) so designated branches (e.g., *Typography*) are independently retrievable without publishing every node as a skill.
5. **Keep four concerns strictly orthogonal:** Authorization (what an actor *may* access) ≠ Inheritance (what rules *apply*) ≠ Relevance (what is *useful* for the task) ≠ Verification (how *trustworthy* it is).
6. **Add first-class Provenance, Verification History, and Retrieval Decision Records** (separate from `McpRequestEvent` Observatory traces).
