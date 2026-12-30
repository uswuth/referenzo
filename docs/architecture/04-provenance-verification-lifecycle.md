# 04 — Provenance, Verification, Proposal Lifecycle, Archival & Versioning

> **Deliverable:** **F** (Provenance & Verification Specification) + Change Proposals, Effective Archival & Versioning Rules  
> **Baseline:** `feat/backend` (`1a5d0fa`)

---

## 1. Revision-Specific Provenance Model

`CONFIRMED PRODUCT REQUIREMENT` + `ARCHITECTURAL RECOMMENDATION`

A single `created_by` column is insufficient. Provenance is **revision-specific**: every `context_provenance_records` row carries a composite foreign key `(context_space_id, node_id, node_version)` referencing `context_node_revisions`. Node-level provenance views aggregate across revisions.

| Field | Meaning |
| --- | --- |
| `origin_type` | `user`, `agent`, `codebase_import`, `external_doc`, `derived`, `manual_verification` |
| `source_node_id` / `source_node_version` | Optional pointer to source node & revision when derived. Composite FK `(context_space_id, source_node_id)` uses `ON DELETE SET NULL (source_node_id)` so history survives deletion without clearing `context_space_id`. |
| `source_uri` | Optional external doc URL, repo path, or import identifier |
| `source_ref` | Commit SHA, file line range, section anchor, or import batch ID |
| `source_hash` | SHA-256 checksum of source content at import/derivation time (enables staleness detection) |
| `actor_id` / `actor_type` | Who created or recorded the provenance entry (`admin`, `agent`, `collaborator`) |

**Key invariants:**
- Multiple provenance records may attach to one `(node_id, node_version)` (multi-source synthesis).
- Modifying a node creates a new `node_version` + `context_node_revisions` row; historical provenance remains pinned to its original revision.
- Agent interpretations (`origin_type = 'agent'`) remain visibly distinct from human-verified sources (`origin_type = 'manual_verification'`).
- When a `source_node_id` publishes a new `content_hash`, dependent derived nodes can be flagged *source changed* without silently overwriting them.

---

## 2. Verification Lifecycle & Change-Category Invalidation

`CONFIRMED PRODUCT REQUIREMENT`

### 2.1 State Machine (Node-Level for v1)

States: `draft`, `needs_review`, `verified`, `deprecated`.

```text
  [human create] ────────────────────────► draft
  [approved agent / import create] ──────► needs_review
  draft ──────► needs_review ◄──────────► verified   (human/admin only via verification.decide)
                    │                        │
                    ▼                        ▼
                deprecated ◄──────────── deprecated
```

### 2.2 Change Categories & Verification Invalidation Matrix

Every node mutation classifies itself into one of four categories (recorded in `context_node_revisions.change_category`):

| Category | Examples | Invalidates `verified` → `needs_review`? | Bumps `node_version`? | Bumps `graph_version`? |
| --- | --- | --- | --- | --- |
| **Semantic** | `content_doc` edit (`content_hash` change), `name`, `summary`, `node_type`, `inheritance_policy`, `directive_id` ownership change | **YES** (`action = 'auto_invalidate'`) | **Yes** | **Yes** |
| **Structural** | `parent_id` reparenting, `sort_order`, `is_entry_point` toggle, `entry_point_slug` change, relationship create/delete | **YES** only if reparented to a different ancestor rule context, **or** if a `depends_on`/`blocks` relationship to a `mandatory_constraint` node is added/removed. **NO** for sibling `sort_order`, `is_entry_point` toggle, `entry_point_slug` change, or `implements`/`references`/`related_to` edges. | **Yes** | **Yes** |
| **Presentation** | Canvas `position_x`, `position_y`, `width`, `height` (ordinary dragging/resizing) | **NO** | No | No |
| **Lifecycle** | `archive`, `restore` | **NO** (preserves pre-archive verification state; restores exactly as archived) | Yes | Yes |

### 2.3 Transition Rules & Non-Conflation Guarantees

- **Agents & imports** never produce `verified` directly; approved agent proposals enter `needs_review`.
- **Approval ≠ verification:** approving a `context_change_proposals` row applies the change into canonical state (`needs_review`); only a separate human `verification.decide` action marks it `verified`.
- `context_verification_records` references `(context_space_id, node_id, node_version, content_hash)` in `context_node_revisions`, preventing orphan or mismatched verification entries.
- `verified` **never** grants access to an unauthorized actor; `needs_review` **never** suppresses an `always_inherit` mandatory rule.

---

## 3. Approval-Gated Change Proposal Lifecycle

`CONFIRMED PRODUCT REQUIREMENT` + `ARCHITECTURAL RECOMMENDATION`

```text
                ┌─► cancelled (by proposer or admin)
                │
   [submit] ──► pending ──► expired (now >= expires_at)
                │
                ├─► rejected (human reviewer with reason)
                │
                └─► approved (atomic tx under lockGraphTx)
```

### 3.1 Lifecycle Guarantees

1. **Creation & Validation:** Validate target workspace/space/graph ownership, caller capability, effective archive state, `idempotency_key` uniqueness per `(workspace_id, proposed_by, idempotency_key)`, and payload schema (component registry / relationship type / cycle check / `base_version` snapshot). Default `expires_at` = 7 days (configurable).
2. **Authorization Revalidation on Approval:** Approval re-checks both the **approver's** authority to approve (human/admin or explicitly authorized reviewer) and that the target resource/space/directive is still `active`.
3. **Optimistic Concurrency & Stale Proposal Rejection:** Inside `lockGraphTx(tx, graphID)`, verify `proposal.base_version == current_entity_version` (for `update`, `move`, `archive`, `delete`, `verify`). If another edit changed the entity in the meantime, approval fails with `409 VERSION_CONFLICT` — it **never** silently overwrites newer state. Callers must submit a new proposal against the current version.
4. **Locking & Idempotency:** Lock graph → lock proposal row (`FOR UPDATE`). If `status = 'approved'` already, return the existing `applied_entity_id` / `applied_version` idempotently without re-applying.
5. **Audit Preservation:** Original `payload`, `rationale`, `proposed_by`, `decided_by`, `decided_reason`, `decided_at`, `applied_entity_id`, `applied_version`, and `applied_at` are retained permanently (never overwritten or silently deleted).
6. **Verification Proposals:** `target_kind = 'verification'`, `operation = 'verify'` represent agent requests to review a node at `base_version`. Approving executes `verification.decide` with the approving human's `actor_id`; it **never** self-verifies as the agent.

---

## 4. Effective Archival Matrix (Recycle-Bin Semantics)

`CONFIRMED PRODUCT REQUIREMENT`

Archived resources are inaccessible through normal application and MCP operations until restored. Parent archival **never** rewrites descendant `status` columns, so restoring a parent restores exact pre-archive child states.

| Resource Type | Behavior When Archived (or Under Archived Parent) | Restore Rule |
| --- | --- | --- |
| **Context Space** | Blocks all normal reads/writes on its Directives, nodes, relationships, assets, proposals, and retrieval (`409 ARCHIVED`). | `POST /:spaceId/restore` bumps `space_version`; independently archived children stay archived. |
| **Context Directive** | Blocks normal access to Directive and its Master Node subtree; removed from discovery and retrieval. | Requires Space `active`; bumps `directive_version` & `space_version`. |
| **Context Node** | Blocks `Update`, `Move`, `BulkUpdatePositions`, and `CreateChild`. Non-cascade archive returns `409` if active children exist. | Requires Space `active`, Directive `active`, and `parent_id` either `NULL` or `active` (`400` if archived, `409` if missing). |
| **Context Relationship** | Hidden from active retrieval & graph views if **either** endpoint (or Space/Directive) is archived. Row stays intact. | Automatically visible again once both endpoints are restored. |
| **Context Asset** | Blocked from normal download/new references; existing references remain intact (`ON DELETE RESTRICT` prevents hard delete). | `POST /:spaceId/assets/:assetId/restore` requires Space `active`. |
| **Change Proposal** | Pending proposals targeting an archived Space/Directive/Node cannot be approved (`409 ARCHIVED`). | Becomes approvable again if target is restored before `expires_at`. |
| **Node Revision** | Immutable history retained across archive/restore; accessible only via authorized admin/historical endpoints. | Never deleted by soft archive. |

**Permanent deletion & Master Node lifecycle invariants:**
- **Permanent deletion (`hard=true`):** Strictly `admin`-only (`canvas.node.hard_delete`). Never available to collaborators or MCP agents.
- **Master Node deletion:** Blocked at the **database boundary** by both `fk_dir_master_node ... ON DELETE RESTRICT` and the `BEFORE DELETE` trigger on `context_nodes` while the owning `context_directives` row exists.
- **Master Node archive / restore / reparenting:** Rejected at the service/API boundary with `409 MASTER_NODE_LIFECYCLE_LOCKED`; archive/restore must go through the owning Directive atomically, and reparenting is additionally blocked by `enforce_node_directive_invariants()`.

---

## 5. Versioning & Complete Retrieval Snapshot

| Version Counter | Scope | Incremented When |
| --- | --- | --- |
| `context_spaces.space_version` | Context Space | Space metadata, `global_context_node_id`, directive create/archive/restore |
| `context_graphs.graph_version` | Context Graph | Node/relationship structural, semantic, or lifecycle mutations (not pure layout drag ticks) |
| `context_directives.directive_version` | Directive | Directive metadata, `default_retrieval_scope`, `inherit_global_rules`, archive/restore |
| `context_nodes.node_version` | Node | Semantic, structural, or lifecycle node mutations (appends `context_node_revisions` row) |
| `context_relationships.relationship_version` | Relationship | Edge label/metadata/type updates |
| `context_assets.asset_version` | Asset | Metadata or binary revision updates |

Every retrieval records a complete snapshot (`space_version`, `graph_version`, `directive_id`/`directive_version`, per-node `node_version`, traversed `via_relationship_version`, and SHA-256 `snapshot_digest`), closing the gap where policy changes could occur without bumping `graph_version`.
