# 02 — PostgreSQL 17 Database Design Specification

> **Deliverable:** **C** (Database Design Specification)  
> **Baseline:** `feat/backend` (`1a5d0fa`) · PostgreSQL 17.12 · Native `uuid`, `timestamptz`, `jsonb`, composite FKs, and `CHECK` constraints.  
> **Proposed New Tables:** **11** (`context_directives`, `context_relationships`, `context_node_revisions`, `context_assets`, `context_asset_references`, `context_provenance_records`, `context_verification_records`, `context_access_grants`, `context_retrieval_decisions`, `context_retrieval_items`, `context_change_proposals`).  
> **Note:** No SQL or migrations have been executed. This document is the blueprint for future migrations.

---

## 1. Existing Tables & Verified Gaps

| Table | Status | Verified Gaps (`VERIFIED EXISTING BEHAVIOR`) |
| --- | --- | --- |
| `workspaces`, `workspace_members`, `workspace_invitations` | Existing | `workspace_members.role` stores `owner`/`admin`/`member`/`viewer` (`model_workspaces.go:11-16`). |
| `context_spaces` | Existing | Missing `global_context_node_id`, `space_version`, `UNIQUE (workspace_id, id)`, `CHECK (status ...)`, `CHECK (created_by_type ...)`. |
| `context_graphs` | Existing | `context_space_id` has `uniqueIndex` (good). Missing composite FK `(workspace_id, context_space_id) -> context_spaces(workspace_id, id)` and `UNIQUE (workspace_id, context_space_id, id)`. |
| `context_nodes` | Existing | Missing `directive_id`, `is_master_node`, FK on `parent_id`, composite ownership FKs, canonical `content_doc`, single `content_schema_version` column, `content_hash`, `node_version`, `verification_state`, `is_entry_point`, `entry_point_slug`, `CHECK` constraints. |
| `mcp_agents`, `mcp_credentials`, `mcp_permissions`, `mcp_agent_connections`, `mcp_request_events` | Existing | `mcp_agent_connections` and `mcp_request_events` retain legacy nullable `project_id` (`model_mcp_agents.go:137,168`). `mcp_permissions` is flat `(agent_id, scope)` with no resource scoping. |

---

## 2. Alterations to Existing Tables

### 2.1 `context_spaces` *(altered)*

| Column / Constraint | Type / Definition | Purpose |
| --- | --- | --- |
| `UNIQUE (workspace_id, id)` | Composite unique key | Target for composite FK from `context_graphs` and `context_access_grants`. |
| `global_context_node_id` | `uuid NULL` | Optional pointer to space's global context root node. |
| `FOREIGN KEY (id, global_context_node_id) REFERENCES context_nodes(context_space_id, id) DEFERRABLE INITIALLY DEFERRED` | Composite FK | Guarantees optional global context root belongs to **this** Context Space. *(Service + trigger verify `parent_id IS NULL` and `is_master_node = false` so global root is distinct from Directive Master Nodes.)* |
| `space_version` | `bigint NOT NULL DEFAULT 1` | Incremented on space metadata, `global_context_node_id`, or directive membership changes. |
| `CHECK (status IN ('active','archived'))` | Check constraint | DB-enforced lifecycle enum. |
| `CHECK (created_by_type IN ('admin','agent','collaborator'))` | Check constraint | DB-enforced canonical actor enum. |

### 2.2 `context_graphs` *(altered)*

| Column / Constraint | Type / Definition | Purpose |
| --- | --- | --- |
| `UNIQUE (context_space_id, id)` | Composite unique key | Target for composite FK from `context_nodes`, `context_relationships`, `context_directives`. |
| `UNIQUE (workspace_id, context_space_id, id)` | Composite unique key | Target for composite FK from `context_retrieval_decisions` and `context_change_proposals`. |
| `FOREIGN KEY (workspace_id, context_space_id) REFERENCES context_spaces(workspace_id, id) ON DELETE CASCADE` | Composite FK | Guarantees `graph.workspace_id` always equals `space.workspace_id`. |
| `CHECK (graph_version >= 1)` | Check constraint | Prevents invalid version state. |

### 2.3 `context_nodes` *(altered)*

| Column / Constraint | Type / Definition | Purpose |
| --- | --- | --- |
| `UNIQUE (graph_id, id)` | Composite unique key | Target for composite FKs from `parent_id`, `context_relationships`, `context_directives`. |
| `UNIQUE (context_space_id, id)` | Composite unique key | Target for space-scoped composite FKs from `context_asset_references`, `context_provenance_records`, `context_access_grants`, `context_spaces.global_context_node_id`. |
| `UNIQUE (graph_id, directive_id, id)` | Composite unique key | Target for same-Directive parent FK enforcing subtree boundaries. |
| `UNIQUE (graph_id, directive_id, is_master_node, id)` | Composite unique key | Target for `context_directives.fk_dir_master_node` proving the referenced node has `is_master_node = true`, belongs to that exact Directive, and is in the same graph. |
| `directive_id` | `uuid NULL` | Owning Directive ID (`NULL` only for optional global context root / global-root subtree). |
| `is_master_node` | `boolean NOT NULL DEFAULT false` | True iff this node is the `1:1` Master Node of `directive_id`. |
| `uq_node_one_master_per_directive` | `UNIQUE (directive_id) WHERE is_master_node = true` (partial unique index) | Enforces at most one Master Node per Directive in the `context_nodes` direction. |
| `FOREIGN KEY (context_space_id, graph_id) REFERENCES context_graphs(context_space_id, id) ON DELETE CASCADE` | Composite FK | Guarantees `node.context_space_id` matches `graph.context_space_id`. |
| `FOREIGN KEY (context_space_id, directive_id) REFERENCES context_directives(context_space_id, id) DEFERRABLE INITIALLY DEFERRED` | Composite FK | Guarantees `directive_id` belongs to the exact same Context Space. |
| `FOREIGN KEY (graph_id, parent_id) REFERENCES context_nodes(graph_id, id) ON DELETE RESTRICT` | Composite self-FK | Prevents cross-graph parenting and silent orphan creation on direct DB deletes. |
| `FOREIGN KEY (graph_id, directive_id, parent_id) REFERENCES context_nodes(graph_id, directive_id, id) ON DELETE RESTRICT` | Composite subtree FK | When `parent_id` and `directive_id` are both non-NULL, PostgreSQL guarantees child and parent belong to the **exact same Directive** in the same graph. |
| `CHECK (NOT is_master_node OR (parent_id IS NULL AND directive_id IS NOT NULL))` | Check constraint | Guarantees every Master Node is a root node tied to a Directive. |
| `summary` | `text NOT NULL DEFAULT ''` | Concise plain-text summary for listings/search (not a duplicated Markdown body). |
| `content_doc` | `jsonb NOT NULL DEFAULT '{"components":[]}'::jsonb` | Single canonical ordered component document. **Does not duplicate `schema_version` inside JSON.** |
| `content_schema_version` | `integer NOT NULL DEFAULT 1` | **Single canonical schema-version source** for `content_doc`. |
| `content_hash` | `text NOT NULL` | SHA-256 hex of canonical `content_doc`. |
| `node_version` | `bigint NOT NULL DEFAULT 1` | Monotonic optimistic-concurrency version per node. |
| `inheritance_policy` | `text NOT NULL DEFAULT 'contextual'` | `always_inherit`, `contextual`, `explicit_only`, `opt_in`, `excluded`. |
| `is_entry_point` | `boolean NOT NULL DEFAULT false` | Hybrid publishable retrieval entry point flag. |
| `entry_point_slug` | `text NULL` | Unique per `context_space_id` when `is_entry_point = true`. |
| `verification_state` | `text NOT NULL DEFAULT 'draft'` | `draft`, `needs_review`, `verified`, `deprecated`. |
| `verified_version` | `bigint NULL` | `node_version` at which verification was last granted. |
| `CHECK (depth >= 0 AND depth <= 32)` | Check constraint | Aligns with `DefaultMaxDepth = 32`. |
| `CHECK (inheritance_policy IN ('always_inherit','contextual','explicit_only','opt_in','excluded'))` | Check constraint | Closed policy enum. |
| `CHECK (verification_state IN ('draft','needs_review','verified','deprecated'))` | Check constraint | Closed verification enum. |
| `CHECK (status IN ('active','archived'))` | Check constraint | Closed lifecycle enum. |
| `CHECK (node_type IN ('requirement','documentation','design','rule','reference','feature'))` | Check constraint | Matches `allowedNodeTypes`. |
| `idx_node_space_entry_slug` | `UNIQUE (context_space_id, entry_point_slug) WHERE is_entry_point = true AND entry_point_slug IS NOT NULL` | Fast, unique publishable entry-point lookup. |

**Minimal DB trigger for Directive subtree & Master Node invariants (PostgreSQL):**
Because `MATCH SIMPLE` skips composite FK checks when `directive_id IS NULL` on a child of a non-NULL parent, a compact `BEFORE INSERT OR UPDATE OR DELETE` trigger `enforce_node_directive_invariants()` enforces:
1. On `INSERT`/`UPDATE`: if `parent_id IS NOT NULL`, `NEW.directive_id IS NOT DISTINCT FROM parent.directive_id`.
2. On `UPDATE`: if `OLD.is_master_node = true`, `NEW.parent_id` must stay `NULL`, `NEW.is_master_node` must stay `true`, and `NEW.directive_id = OLD.directive_id`.
3. On `INSERT`/`UPDATE`: a node referenced by `context_spaces.global_context_node_id` cannot have `is_master_node = true` or `parent_id IS NOT NULL`.
4. On `DELETE`: a node with `OLD.is_master_node = true` cannot be deleted while its owning `context_directives` row still exists (in addition to `fk_dir_master_node ... ON DELETE RESTRICT`).

*(Service & API boundary: archiving or restoring a Master Node directly is rejected with `409 MASTER_NODE_LIFECYCLE_LOCKED`; lifecycle transitions go through its owning Directive atomically.)*

---

## 3. Proposed New Tables (11 Total)

### 3.1 `context_directives`

```sql
CREATE TABLE context_directives (
    id                      uuid PRIMARY KEY,
    context_space_id        uuid NOT NULL,
    graph_id                uuid NOT NULL,
    master_node_id          uuid NOT NULL,
    master_node_is_master   boolean NOT NULL DEFAULT true CHECK (master_node_is_master = true),
    name                    text NOT NULL,
    slug                    text NOT NULL,
    description             text NOT NULL DEFAULT '',
    icon                    text NOT NULL DEFAULT '',
    color                   text NOT NULL DEFAULT '',
    default_retrieval_scope text NOT NULL DEFAULT 'branch',
    inherit_global_rules    boolean NOT NULL DEFAULT true,
    sort_order              integer NOT NULL DEFAULT 0,
    directive_version       bigint NOT NULL DEFAULT 1,
    status                  text NOT NULL DEFAULT 'active',
    created_by              uuid NOT NULL,
    created_by_type         text NOT NULL,
    created_at              timestamptz NOT NULL,
    updated_at              timestamptz NOT NULL,
    archived_at             timestamptz NULL,
    CONSTRAINT fk_dir_space_graph FOREIGN KEY (context_space_id, graph_id)
        REFERENCES context_graphs(context_space_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_dir_master_node FOREIGN KEY (graph_id, id, master_node_is_master, master_node_id)
        REFERENCES context_nodes(graph_id, directive_id, is_master_node, id) ON DELETE RESTRICT
        DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT uq_dir_graph_id UNIQUE (graph_id, id),
    CONSTRAINT uq_dir_space_id UNIQUE (context_space_id, id),
    CONSTRAINT uq_dir_space_slug UNIQUE (context_space_id, slug),
    CONSTRAINT uq_dir_master_node UNIQUE (master_node_id),
    CONSTRAINT ck_dir_status CHECK (status IN ('active','archived')),
    CONSTRAINT ck_dir_actor CHECK (created_by_type IN ('admin','agent','collaborator')),
    CONSTRAINT ck_dir_scope CHECK (default_retrieval_scope IN ('master_only','branch','with_relations'))
);
CREATE INDEX idx_dir_space_status_order ON context_directives (context_space_id, status, sort_order, created_at);
```

Notice `fk_dir_master_node` references `(graph_id, directive_id, is_master_node, id)` with `master_node_is_master = true`: PostgreSQL itself proves the Master Node is marked `is_master_node = true`, is a root node (`ck_node_master_root`), and belongs to **this exact Directive** and **this exact graph**. Combined with `uq_dir_master_node` and `uq_node_one_master_per_directive`, the `1:1` invariant holds in **both directions**. Both rows are inserted atomically in one transaction with `DEFERRABLE INITIALLY DEFERRED`.

### 3.2 `context_relationships`

```sql
CREATE TABLE context_relationships (
    id                   uuid PRIMARY KEY,
    context_space_id     uuid NOT NULL,
    graph_id             uuid NOT NULL,
    source_node_id       uuid NOT NULL,
    target_node_id       uuid NOT NULL,
    relationship_type    text NOT NULL,
    label                text NOT NULL DEFAULT '',
    metadata             jsonb NOT NULL DEFAULT '{}'::jsonb,
    relationship_version bigint NOT NULL DEFAULT 1,
    created_by           uuid NOT NULL,
    created_by_type      text NOT NULL,
    created_at           timestamptz NOT NULL,
    updated_at           timestamptz NOT NULL,
    CONSTRAINT fk_rel_space_graph FOREIGN KEY (context_space_id, graph_id)
        REFERENCES context_graphs(context_space_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_rel_source FOREIGN KEY (graph_id, source_node_id)
        REFERENCES context_nodes(graph_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_rel_target FOREIGN KEY (graph_id, target_node_id)
        REFERENCES context_nodes(graph_id, id) ON DELETE CASCADE,
    CONSTRAINT ck_rel_no_self_loop CHECK (source_node_id <> target_node_id),
    CONSTRAINT ck_rel_type CHECK (relationship_type IN ('depends_on','blocks','implements','references','related_to')),
    CONSTRAINT ck_rel_actor CHECK (created_by_type IN ('admin','agent','collaborator')),
    CONSTRAINT uq_rel_graph_id UNIQUE (graph_id, id),
    CONSTRAINT uq_rel_edge UNIQUE (graph_id, source_node_id, target_node_id, relationship_type)
);
CREATE INDEX idx_rel_graph_source ON context_relationships (graph_id, source_node_id, relationship_type);
CREATE INDEX idx_rel_graph_target ON context_relationships (graph_id, target_node_id, relationship_type);
```

### 3.3 `context_node_revisions`

```sql
CREATE TABLE context_node_revisions (
    id                     uuid PRIMARY KEY,
    context_space_id       uuid NOT NULL,
    graph_id               uuid NOT NULL,
    node_id                uuid NOT NULL,
    node_version           bigint NOT NULL,
    graph_version          bigint NOT NULL,
    name                   text NOT NULL,
    node_type              text NOT NULL,
    summary                text NOT NULL DEFAULT '',
    content_doc            jsonb NOT NULL,
    content_schema_version integer NOT NULL,
    content_hash           text NOT NULL,
    inheritance_policy     text NOT NULL,
    change_category        text NOT NULL CHECK (change_category IN ('semantic','structural','presentation','lifecycle')),
    change_summary         text NOT NULL DEFAULT '',
    changed_by             uuid NOT NULL,
    changed_by_type        text NOT NULL,
    created_at             timestamptz NOT NULL,
    CONSTRAINT fk_rev_node_graph FOREIGN KEY (graph_id, node_id)
        REFERENCES context_nodes(graph_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_rev_node_space FOREIGN KEY (context_space_id, node_id)
        REFERENCES context_nodes(context_space_id, id) ON DELETE CASCADE,
    CONSTRAINT uq_rev_node_version UNIQUE (node_id, node_version),
    CONSTRAINT uq_rev_space_node_version UNIQUE (context_space_id, node_id, node_version),
    CONSTRAINT uq_rev_node_ver_hash UNIQUE (context_space_id, node_id, node_version, content_hash),
    CONSTRAINT ck_rev_actor CHECK (changed_by_type IN ('admin','agent','collaborator'))
);
CREATE INDEX idx_rev_graph_version ON context_node_revisions (graph_id, graph_version);
```

### 3.4 `context_assets`

```sql
CREATE TABLE context_assets (
    id               uuid PRIMARY KEY,
    context_space_id uuid NOT NULL REFERENCES context_spaces(id) ON DELETE CASCADE,
    storage_key      text NOT NULL UNIQUE,
    file_name        text NOT NULL,
    mime_type        text NOT NULL,
    byte_size        bigint NOT NULL CHECK (byte_size >= 0),
    sha256_checksum  text NOT NULL,
    asset_version    bigint NOT NULL DEFAULT 1,
    status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
    created_by       uuid NOT NULL,
    created_by_type  text NOT NULL CHECK (created_by_type IN ('admin','agent','collaborator')),
    created_at       timestamptz NOT NULL,
    updated_at       timestamptz NOT NULL,
    archived_at      timestamptz NULL,
    CONSTRAINT uq_asset_space_id UNIQUE (context_space_id, id)
);
CREATE INDEX idx_asset_space_status ON context_assets (context_space_id, status, created_at);
```

### 3.5 `context_asset_references`

```sql
CREATE TABLE context_asset_references (
    context_space_id uuid NOT NULL,
    asset_id         uuid NOT NULL,
    node_id          uuid NOT NULL,
    component_id     uuid NOT NULL,
    created_at       timestamptz NOT NULL,
    PRIMARY KEY (asset_id, node_id, component_id),
    CONSTRAINT fk_asset_ref_asset FOREIGN KEY (context_space_id, asset_id)
        REFERENCES context_assets(context_space_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_asset_ref_node FOREIGN KEY (context_space_id, node_id)
        REFERENCES context_nodes(context_space_id, id) ON DELETE CASCADE
);
CREATE INDEX idx_asset_ref_node ON context_asset_references (node_id);
```

Cross-Context-Space asset references are now **physically impossible** in PostgreSQL.

### 3.6 `context_provenance_records` *(revision-specific)*

```sql
CREATE TABLE context_provenance_records (
    id                  uuid PRIMARY KEY,
    context_space_id    uuid NOT NULL,
    node_id             uuid NOT NULL,
    node_version        bigint NOT NULL,
    origin_type         text NOT NULL CHECK (origin_type IN ('user','agent','codebase_import','external_doc','derived','manual_verification')),
    source_node_id      uuid NULL,
    source_node_version bigint NULL,
    source_uri          text NOT NULL DEFAULT '',
    source_ref          text NOT NULL DEFAULT '',
    source_hash         text NOT NULL DEFAULT '',
    note                text NOT NULL DEFAULT '',
    actor_id            uuid NOT NULL,
    actor_type          text NOT NULL CHECK (actor_type IN ('admin','agent','collaborator')),
    created_at          timestamptz NOT NULL,
    CONSTRAINT fk_prov_revision FOREIGN KEY (context_space_id, node_id, node_version)
        REFERENCES context_node_revisions(context_space_id, node_id, node_version) ON DELETE CASCADE,
    CONSTRAINT fk_prov_source_node FOREIGN KEY (context_space_id, source_node_id)
        REFERENCES context_nodes(context_space_id, id) ON DELETE SET NULL (source_node_id),
    CONSTRAINT fk_prov_source_revision FOREIGN KEY (context_space_id, source_node_id, source_node_version)
        REFERENCES context_node_revisions(context_space_id, node_id, node_version)
        ON DELETE SET NULL (source_node_id, source_node_version),
    CONSTRAINT ck_prov_source_ver CHECK (source_node_version IS NULL OR source_node_id IS NOT NULL)
);
CREATE INDEX idx_prov_node_version ON context_provenance_records (node_id, node_version, created_at);
CREATE INDEX idx_prov_source_node ON context_provenance_records (source_node_id) WHERE source_node_id IS NOT NULL;
```

- `fk_prov_revision` guarantees every provenance record references a real destination revision in the exact same Context Space.
- `fk_prov_source_node` and `fk_prov_source_revision` enforce the 3 valid `(source_node_id, source_node_version)` combinations: `(NULL, NULL)` (non-derived origin), `(id, NULL)` (node-level source link), and `(id, version)` (exact existing source revision in the same Context Space).
- Both FKs use PostgreSQL 15+ column-list `ON DELETE SET NULL` so `context_space_id` is preserved if a source node or revision is later deleted.

### 3.7 `context_verification_records`

```sql
CREATE TABLE context_verification_records (
    id               uuid PRIMARY KEY,
    context_space_id uuid NOT NULL,
    node_id          uuid NOT NULL,
    node_version     bigint NOT NULL,
    content_hash     text NOT NULL,
    from_state       text NOT NULL CHECK (from_state IN ('draft','needs_review','verified','deprecated')),
    to_state         text NOT NULL CHECK (to_state IN ('draft','needs_review','verified','deprecated')),
    action           text NOT NULL CHECK (action IN ('propose','decide','auto_invalidate')),
    reason           text NOT NULL DEFAULT '',
    actor_id         uuid NOT NULL,
    actor_type       text NOT NULL CHECK (actor_type IN ('admin','agent','collaborator')),
    created_at       timestamptz NOT NULL,
    CONSTRAINT fk_ver_revision_hash FOREIGN KEY (context_space_id, node_id, node_version, content_hash)
        REFERENCES context_node_revisions(context_space_id, node_id, node_version, content_hash) ON DELETE CASCADE
);
CREATE INDEX idx_ver_node_time ON context_verification_records (node_id, created_at DESC);
```

Guarantees verification history can never reference a nonexistent node revision or mismatched `content_hash`.

### 3.8 `context_access_grants` *(typed nullable composite FKs — zero polymorphism)*

```sql
CREATE TABLE context_access_grants (
    id               uuid PRIMARY KEY,
    workspace_id     uuid NOT NULL,
    context_space_id uuid NOT NULL,
    principal_type   text NOT NULL CHECK (principal_type IN ('agent','collaborator')),
    principal_id     uuid NOT NULL,
    space_id         uuid NULL,
    directive_id     uuid NULL,
    node_id          uuid NULL,
    capability       text NOT NULL,
    effect           text NOT NULL CHECK (effect IN ('allow','deny')),
    created_by       uuid NOT NULL,
    created_at       timestamptz NOT NULL,
    updated_at       timestamptz NOT NULL,
    CONSTRAINT ck_grant_exactly_one_scope CHECK (num_nonnulls(space_id, directive_id, node_id) = 1),
    CONSTRAINT fk_grant_space_ws FOREIGN KEY (workspace_id, context_space_id)
        REFERENCES context_spaces(workspace_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_grant_space_target FOREIGN KEY (workspace_id, space_id)
        REFERENCES context_spaces(workspace_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_grant_directive_target FOREIGN KEY (context_space_id, directive_id)
        REFERENCES context_directives(context_space_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_grant_node_target FOREIGN KEY (context_space_id, node_id)
        REFERENCES context_nodes(context_space_id, id) ON DELETE CASCADE,
    CONSTRAINT ck_grant_space_matches CHECK (space_id IS NULL OR space_id = context_space_id)
);
CREATE UNIQUE INDEX uq_access_grant_space
    ON context_access_grants (workspace_id, principal_type, principal_id, space_id, capability)
    WHERE space_id IS NOT NULL;
CREATE UNIQUE INDEX uq_access_grant_directive
    ON context_access_grants (workspace_id, principal_type, principal_id, directive_id, capability)
    WHERE directive_id IS NOT NULL;
CREATE UNIQUE INDEX uq_access_grant_node
    ON context_access_grants (workspace_id, principal_type, principal_id, node_id, capability)
    WHERE node_id IS NOT NULL;
CREATE INDEX idx_access_grant_lookup
    ON context_access_grants (workspace_id, context_space_id, principal_type, principal_id);
```

**Trade-off:** Slightly wider row (3 nullable UUIDs) in exchange for **100% native PostgreSQL referential integrity** and automatic `ON DELETE CASCADE` without polymorphic orphan bugs or extra join tables.

### 3.9 `context_retrieval_decisions`

```sql
CREATE TABLE context_retrieval_decisions (
    id                uuid PRIMARY KEY,
    workspace_id      uuid NOT NULL,
    context_space_id  uuid NOT NULL,
    graph_id          uuid NOT NULL,
    space_version     bigint NOT NULL,
    graph_version     bigint NOT NULL,
    directive_id      uuid NULL,
    directive_version bigint NULL,
    snapshot_digest   text NOT NULL,   -- SHA-256 of canonical snapshot input (see 03-retrieval-and-mcp.md §D.4)
    snapshot_at       timestamptz NOT NULL, -- captured inside Phase 1 REPEATABLE READ READ ONLY tx
    actor_id          uuid NOT NULL,
    actor_type        text NOT NULL CHECK (actor_type IN ('admin','agent','collaborator')),
    entry_point_kind  text NOT NULL CHECK (entry_point_kind IN ('directive','entry_point','node','task_query')),
    entry_point_id    uuid NULL,
    task_ref          text NOT NULL DEFAULT '',
    query_summary     text NOT NULL DEFAULT '',
    selected_count    integer NOT NULL DEFAULT 0,
    excluded_count    integer NOT NULL DEFAULT 0,
    denied_count      integer NOT NULL DEFAULT 0,
    conflict_count    integer NOT NULL DEFAULT 0,
    truncated         boolean NOT NULL DEFAULT false,
    created_at        timestamptz NOT NULL, -- Phase 2 audit-record insertion time
    CONSTRAINT fk_ret_ws_space_graph FOREIGN KEY (workspace_id, context_space_id, graph_id)
        REFERENCES context_graphs(workspace_id, context_space_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_ret_directive FOREIGN KEY (context_space_id, directive_id)
        REFERENCES context_directives(context_space_id, id) ON DELETE SET NULL (directive_id)
);
CREATE INDEX idx_ret_space_time ON context_retrieval_decisions (context_space_id, created_at DESC);
CREATE INDEX idx_ret_actor_time ON context_retrieval_decisions (actor_id, created_at DESC);
```

### 3.10 `context_retrieval_items`

```sql
CREATE TABLE context_retrieval_items (
    retrieval_id              uuid NOT NULL REFERENCES context_retrieval_decisions(id) ON DELETE CASCADE,
    node_id                   uuid NOT NULL,   -- intentionally no FK so audit survives hard delete
    node_version              bigint NOT NULL,
    disposition               text NOT NULL CHECK (disposition IN ('selected','excluded','denied')),
    selection_reason          text NOT NULL CHECK (selection_reason IN (
        'entry_point','explicit_request','always_inherit_rule','global_rule',
        'mandatory_constraint','ancestor_context','relationship_traversal',
        'task_relevance','excluded_policy','not_relevant','archived','auth_denied','token_budget'
    )),
    via_relationship_id       uuid NULL,
    via_relationship_version  bigint NULL,
    relevance_score           double precision NULL,
    PRIMARY KEY (retrieval_id, node_id, selection_reason)
);
```

*Privacy rule:* `denied` rows are stored strictly for **admin audit inspection**; agent-facing retrieval responses and `referenzo_explain_retrieval` return only aggregate `denied_count` (never unauthorized `node_id`s, names, slugs, or content).

### 3.11 `context_change_proposals` *(approval-gated MCP writes)*

```sql
CREATE TABLE context_change_proposals (
    id                uuid PRIMARY KEY,
    workspace_id      uuid NOT NULL,
    context_space_id  uuid NOT NULL,
    graph_id          uuid NOT NULL,
    target_kind            text NOT NULL CHECK (target_kind IN ('node','relationship','directive','verification')),
    target_node_id         uuid NULL,
    target_relationship_id uuid NULL,
    target_directive_id    uuid NULL,
    operation              text NOT NULL CHECK (operation IN ('create','update','move','archive','delete','verify')),
    base_version           bigint NULL,
    idempotency_key        text NOT NULL,
    payload                jsonb NOT NULL,
    rationale              text NOT NULL DEFAULT '',
    status                 text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled','expired')),
    proposed_by            uuid NOT NULL,
    proposed_by_type       text NOT NULL CHECK (proposed_by_type IN ('agent','collaborator')),
    decided_by             uuid NULL,
    decided_reason         text NOT NULL DEFAULT '',
    applied_entity_id      uuid NULL,
    applied_version        bigint NULL,
    expires_at             timestamptz NOT NULL,
    created_at             timestamptz NOT NULL,
    decided_at             timestamptz NULL,
    applied_at             timestamptz NULL,
    CONSTRAINT fk_prop_ws_space_graph FOREIGN KEY (workspace_id, context_space_id, graph_id)
        REFERENCES context_graphs(workspace_id, context_space_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_prop_target_node FOREIGN KEY (graph_id, target_node_id)
        REFERENCES context_nodes(graph_id, id) ON DELETE SET NULL (target_node_id),
    CONSTRAINT fk_prop_target_rel FOREIGN KEY (graph_id, target_relationship_id)
        REFERENCES context_relationships(graph_id, id) ON DELETE SET NULL (target_relationship_id),
    CONSTRAINT fk_prop_target_dir FOREIGN KEY (graph_id, target_directive_id)
        REFERENCES context_directives(graph_id, id) ON DELETE SET NULL (target_directive_id),
    CONSTRAINT ck_prop_at_most_one_target CHECK (num_nonnulls(target_node_id, target_relationship_id, target_directive_id) <= 1),
    CONSTRAINT ck_prop_kind_op_target CHECK (
        (operation = 'create'
            AND target_kind IN ('node','relationship','directive')
            AND num_nonnulls(target_node_id, target_relationship_id, target_directive_id) = 0)
        OR (target_kind = 'node'
            AND operation IN ('update','move','archive','delete')
            AND target_node_id IS NOT NULL
            AND target_relationship_id IS NULL
            AND target_directive_id IS NULL
            AND base_version IS NOT NULL)
        OR (target_kind = 'relationship'
            AND operation IN ('update','delete')
            AND target_relationship_id IS NOT NULL
            AND target_node_id IS NULL
            AND target_directive_id IS NULL
            AND base_version IS NOT NULL)
        OR (target_kind = 'directive'
            AND operation IN ('update','archive','delete')
            AND target_directive_id IS NOT NULL
            AND target_node_id IS NULL
            AND target_relationship_id IS NULL
            AND base_version IS NOT NULL)
        OR (target_kind = 'verification'
            AND operation = 'verify'
            AND target_node_id IS NOT NULL
            AND target_relationship_id IS NULL
            AND target_directive_id IS NULL
            AND base_version IS NOT NULL)
    ),
    CONSTRAINT uq_prop_idempotency UNIQUE (workspace_id, proposed_by, idempotency_key)
);
CREATE INDEX idx_prop_space_status ON context_change_proposals (context_space_id, status, created_at DESC);
```

---

## 4. Concurrency & Locking Protocol

1. **Canonical graph lock:** Every mutating operation on `context_directives`, `context_nodes`, `context_relationships`, `context_node_revisions`, `context_verification_records`, or proposal approval acquires `lockGraphTx(tx, graphID)` (`SELECT id FROM context_graphs WHERE id = $1 FOR UPDATE`) **first** inside the transaction.
2. **Proposal approval lock:** Locks graph → locks proposal row (`FOR UPDATE`) → checks `status == 'pending'` and `now < expires_at` → revalidates approver authorization → checks `base_version == current_version` → applies mutation → writes revision + provenance → sets `status = 'approved'`, `applied_entity_id`, `applied_version`, `applied_at`. Re-approving an already-`approved` proposal is idempotent (returns existing result).
3. **`BulkUpdatePositions`:** Acquires `lockGraphTx`, rejects duplicate IDs (`400`), rejects archived nodes/spaces, and does **not** bump `graph_version` or invalidate verification (pure `presentation` change).
4. **Cycle checks under lock:** For `depends_on` and `blocks`, cycle detection runs **inside** the transaction after `lockGraphTx`.
5. **Retrieval snapshot & separate audit write:** Retrieval reads execute inside one `REPEATABLE READ READ ONLY` transaction capturing `(space_version, graph_version, directive_version, per-node node_version, traversed relationship_version, snapshot_digest)`. Durable audit persistence (`context_retrieval_decisions` + `context_retrieval_items`) runs in a **separate short read-write transaction** *after* the read snapshot commits. If audit persistence fails, the error is logged/metered and the response sets `explanation_persisted: false` rather than claiming durability silently.
