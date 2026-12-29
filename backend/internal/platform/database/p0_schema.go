package database

import (
	"fmt"
	"strings"

	"gorm.io/gorm"
)

// p0MigrationLockKey is a stable, application-dedicated PostgreSQL advisory
// lock key used to serialize concurrent schema migration runs inside a
// transaction (released automatically on commit or rollback).
const p0MigrationLockKey int64 = 7492018364519027

// ApplyP0Schema runs the idempotent, dependency-ordered PostgreSQL 17 DDL
// migration for the Referenzo P0 architecture. It enforces:
//   - Transaction-scoped advisory lock serialization across concurrent migrators
//   - Pre-flight ownership/parent integrity checks on existing rows
//   - Columns, unique keys, composite FKs, and CHECK constraints on existing tables
//   - All 11 P0 tables in strict dependency order
//   - Bidirectional 1:1 Directive Master Node invariants + trigger
//   - Typed nullable FKs (zero polymorphism) on access grants and change proposals
//   - Revision-specific provenance & verification with PG15+ column-list SET NULL
//   - Idempotent backfill of existing context_nodes into content_doc, revisions, and provenance
//   - Post-backfill count and integrity verification
func ApplyP0Schema(db *gorm.DB) error {
	steps := []struct {
		name string
		sql  string
	}{
		{"preflight_integrity", p0PreflightSQL},
		{"alter_existing_tables", p0AlterExistingSQL},
		{"create_p0_tables", p0CreateTablesSQL},
		{"create_directive_trigger", p0TriggerSQL},
		{"backfill_nodes", p0BackfillNodesSQL},
		{"backfill_revisions_and_provenance", p0BackfillRevisionsSQL},
		{"post_backfill_validation", p0PostValidationSQL},
	}

	return db.Session(&gorm.Session{PrepareStmt: false}).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", p0MigrationLockKey).Error; err != nil {
			return fmt.Errorf("p0 schema advisory lock failed: %w", err)
		}
		for _, step := range steps {
			for _, stmt := range splitSQLStatements(step.sql) {
				if err := tx.Exec(stmt).Error; err != nil {
					return fmt.Errorf("p0 schema step %s failed: %w", step.name, err)
				}
			}
		}
		return nil
	})
}

// splitSQLStatements splits a SQL script into individual statements on ';'
// while preserving '$$' dollar-quoted blocks (DO/FUNCTION bodies) and ignoring
// '--' line comments.
func splitSQLStatements(script string) []string {
	var stmts []string
	var cur strings.Builder
	inDollar := false
	inSingle := false
	for i := 0; i < len(script); i++ {
		ch := script[i]
		if !inDollar && !inSingle && ch == '-' && i+1 < len(script) && script[i+1] == '-' {
			for i < len(script) && script[i] != '\n' {
				i++
			}
			cur.WriteByte('\n')
			continue
		}
		if !inSingle && ch == '$' && i+1 < len(script) && script[i+1] == '$' {
			inDollar = !inDollar
			cur.WriteString("$$")
			i++
			continue
		}
		if !inDollar && ch == '\'' {
			inSingle = !inSingle
			cur.WriteByte(ch)
			continue
		}
		if !inDollar && !inSingle && ch == ';' {
			if s := strings.TrimSpace(cur.String()); s != "" {
				stmts = append(stmts, s)
			}
			cur.Reset()
			continue
		}
		cur.WriteByte(ch)
	}
	if s := strings.TrimSpace(cur.String()); s != "" {
		stmts = append(stmts, s)
	}
	return stmts
}

const p0PreflightSQL = `
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'context_graphs'
	) AND EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'context_spaces'
	) THEN
		IF EXISTS (
			SELECT 1 FROM context_graphs g
			JOIN context_spaces s ON s.id = g.context_space_id
			WHERE g.workspace_id <> s.workspace_id
		) THEN
			RAISE EXCEPTION 'preflight failed: context_graphs.workspace_id mismatch with context_spaces.workspace_id';
		END IF;
	END IF;

	IF EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'context_nodes'
	) AND EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'context_graphs'
	) THEN
		IF EXISTS (
			SELECT 1 FROM context_nodes n
			JOIN context_graphs g ON g.id = n.graph_id
			WHERE n.context_space_id <> g.context_space_id
		) THEN
			RAISE EXCEPTION 'preflight failed: context_nodes.context_space_id mismatch with context_graphs.context_space_id';
		END IF;
		IF EXISTS (
			SELECT 1 FROM context_nodes n
			WHERE n.parent_id IS NOT NULL
			  AND NOT EXISTS (
				SELECT 1 FROM context_nodes p WHERE p.id = n.parent_id AND p.graph_id = n.graph_id
			  )
		) THEN
			RAISE EXCEPTION 'preflight failed: dangling or cross-graph context_nodes.parent_id detected';
		END IF;
	END IF;
END $$;
`

const p0AlterExistingSQL = `
-- 2.1 context_spaces
ALTER TABLE context_spaces
	ADD COLUMN IF NOT EXISTS global_context_node_id uuid NULL,
	ADD COLUMN IF NOT EXISTS space_version bigint NOT NULL DEFAULT 1;

DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_cs_ws_id') THEN
		ALTER TABLE context_spaces ADD CONSTRAINT uq_cs_ws_id UNIQUE (workspace_id, id);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_cs_status') THEN
		ALTER TABLE context_spaces ADD CONSTRAINT ck_cs_status CHECK (status IN ('active','archived'));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_cs_actor') THEN
		ALTER TABLE context_spaces ADD CONSTRAINT ck_cs_actor CHECK (created_by_type IN ('admin','agent','collaborator'));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_cs_version') THEN
		ALTER TABLE context_spaces ADD CONSTRAINT ck_cs_version CHECK (space_version >= 1);
	END IF;
END $$;

-- 2.2 context_graphs
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_cg_space_id') THEN
		ALTER TABLE context_graphs ADD CONSTRAINT uq_cg_space_id UNIQUE (context_space_id, id);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_cg_ws_space_id') THEN
		ALTER TABLE context_graphs ADD CONSTRAINT uq_cg_ws_space_id UNIQUE (workspace_id, context_space_id, id);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_cg_ws_space') THEN
		ALTER TABLE context_graphs
			ADD CONSTRAINT fk_cg_ws_space FOREIGN KEY (workspace_id, context_space_id)
			REFERENCES context_spaces(workspace_id, id) ON DELETE CASCADE;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_cg_version') THEN
		ALTER TABLE context_graphs ADD CONSTRAINT ck_cg_version CHECK (graph_version >= 1);
	END IF;
END $$;

-- 2.3 context_nodes
ALTER TABLE context_nodes
	ADD COLUMN IF NOT EXISTS directive_id uuid NULL,
	ADD COLUMN IF NOT EXISTS is_master_node boolean NOT NULL DEFAULT false,
	ADD COLUMN IF NOT EXISTS summary text NOT NULL DEFAULT '',
	ADD COLUMN IF NOT EXISTS content_doc jsonb NOT NULL DEFAULT '{"components":[]}'::jsonb,
	ADD COLUMN IF NOT EXISTS content_schema_version integer NOT NULL DEFAULT 1,
	ADD COLUMN IF NOT EXISTS content_hash text NOT NULL DEFAULT '',
	ADD COLUMN IF NOT EXISTS node_version bigint NOT NULL DEFAULT 1,
	ADD COLUMN IF NOT EXISTS inheritance_policy text NOT NULL DEFAULT 'contextual',
	ADD COLUMN IF NOT EXISTS is_entry_point boolean NOT NULL DEFAULT false,
	ADD COLUMN IF NOT EXISTS entry_point_slug text NULL,
	ADD COLUMN IF NOT EXISTS verification_state text NOT NULL DEFAULT 'draft',
	ADD COLUMN IF NOT EXISTS verified_version bigint NULL;

DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_node_graph_id') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT uq_node_graph_id UNIQUE (graph_id, id);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_node_space_id') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT uq_node_space_id UNIQUE (context_space_id, id);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_node_graph_dir_id') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT uq_node_graph_dir_id UNIQUE (graph_id, directive_id, id);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_node_graph_dir_master_id') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT uq_node_graph_dir_master_id UNIQUE (graph_id, directive_id, is_master_node, id);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_node_space_graph') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT fk_node_space_graph FOREIGN KEY (context_space_id, graph_id)
			REFERENCES context_graphs(context_space_id, id) ON DELETE CASCADE;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_node_parent_graph') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT fk_node_parent_graph FOREIGN KEY (graph_id, parent_id)
			REFERENCES context_nodes(graph_id, id) ON DELETE RESTRICT;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_node_parent_directive') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT fk_node_parent_directive FOREIGN KEY (graph_id, directive_id, parent_id)
			REFERENCES context_nodes(graph_id, directive_id, id) ON DELETE RESTRICT;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_master_root') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT ck_node_master_root CHECK (NOT is_master_node OR (parent_id IS NULL AND directive_id IS NOT NULL));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_depth') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT ck_node_depth CHECK (depth >= 0 AND depth <= 32);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_policy') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT ck_node_policy CHECK (inheritance_policy IN ('always_inherit','contextual','explicit_only','opt_in','excluded'));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_ver_state') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT ck_node_ver_state CHECK (verification_state IN ('draft','needs_review','verified','deprecated'));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_status') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT ck_node_status CHECK (status IN ('active','archived'));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_type') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT ck_node_type CHECK (node_type IN ('requirement','documentation','design','rule','reference','feature'));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_actor') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT ck_node_actor CHECK (created_by_type IN ('admin','agent','collaborator'));
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_version') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT ck_node_version CHECK (node_version >= 1);
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_node_schema_version') THEN
		ALTER TABLE context_nodes ADD CONSTRAINT ck_node_schema_version CHECK (content_schema_version >= 1);
	END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_node_one_master_per_directive
	ON context_nodes (directive_id) WHERE is_master_node = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_node_space_entry_slug
	ON context_nodes (context_space_id, entry_point_slug)
	WHERE is_entry_point = true AND entry_point_slug IS NOT NULL;
`

const p0CreateTablesSQL = `
-- 3.1 context_directives
CREATE TABLE IF NOT EXISTS context_directives (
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
	CONSTRAINT ck_dir_scope CHECK (default_retrieval_scope IN ('master_only','branch','with_relations')),
	CONSTRAINT ck_dir_version CHECK (directive_version >= 1)
);
CREATE INDEX IF NOT EXISTS idx_dir_space_status_order
	ON context_directives (context_space_id, status, sort_order, created_at);

-- Deferred cross-table FKs referencing context_directives / context_nodes
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_node_space_directive') THEN
		ALTER TABLE context_nodes
			ADD CONSTRAINT fk_node_space_directive FOREIGN KEY (context_space_id, directive_id)
			REFERENCES context_directives(context_space_id, id)
			DEFERRABLE INITIALLY DEFERRED;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_cs_global_context_node') THEN
		ALTER TABLE context_spaces
			ADD CONSTRAINT fk_cs_global_context_node FOREIGN KEY (id, global_context_node_id)
			REFERENCES context_nodes(context_space_id, id)
			DEFERRABLE INITIALLY DEFERRED;
	END IF;
END $$;

-- 3.2 context_relationships
CREATE TABLE IF NOT EXISTS context_relationships (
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
	CONSTRAINT ck_rel_version CHECK (relationship_version >= 1),
	CONSTRAINT uq_rel_graph_id UNIQUE (graph_id, id),
	CONSTRAINT uq_rel_edge UNIQUE (graph_id, source_node_id, target_node_id, relationship_type)
);
CREATE INDEX IF NOT EXISTS idx_rel_graph_source ON context_relationships (graph_id, source_node_id, relationship_type);
CREATE INDEX IF NOT EXISTS idx_rel_graph_target ON context_relationships (graph_id, target_node_id, relationship_type);

-- 3.3 context_node_revisions
CREATE TABLE IF NOT EXISTS context_node_revisions (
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
CREATE INDEX IF NOT EXISTS idx_rev_graph_version ON context_node_revisions (graph_id, graph_version);

-- 3.4 context_assets
CREATE TABLE IF NOT EXISTS context_assets (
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
CREATE INDEX IF NOT EXISTS idx_asset_space_status ON context_assets (context_space_id, status, created_at);

-- 3.5 context_asset_references
CREATE TABLE IF NOT EXISTS context_asset_references (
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
CREATE INDEX IF NOT EXISTS idx_asset_ref_node ON context_asset_references (node_id);

-- 3.6 context_provenance_records
CREATE TABLE IF NOT EXISTS context_provenance_records (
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
CREATE INDEX IF NOT EXISTS idx_prov_node_version ON context_provenance_records (node_id, node_version, created_at);
CREATE INDEX IF NOT EXISTS idx_prov_source_node ON context_provenance_records (source_node_id) WHERE source_node_id IS NOT NULL;

-- 3.7 context_verification_records
CREATE TABLE IF NOT EXISTS context_verification_records (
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
CREATE INDEX IF NOT EXISTS idx_ver_node_time ON context_verification_records (node_id, created_at DESC);

-- 3.8 context_access_grants
CREATE TABLE IF NOT EXISTS context_access_grants (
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
CREATE UNIQUE INDEX IF NOT EXISTS uq_access_grant_space
	ON context_access_grants (workspace_id, principal_type, principal_id, space_id, capability)
	WHERE space_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_access_grant_directive
	ON context_access_grants (workspace_id, principal_type, principal_id, directive_id, capability)
	WHERE directive_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_access_grant_node
	ON context_access_grants (workspace_id, principal_type, principal_id, node_id, capability)
	WHERE node_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_access_grant_lookup
	ON context_access_grants (workspace_id, context_space_id, principal_type, principal_id);

-- 3.9 context_retrieval_decisions
CREATE TABLE IF NOT EXISTS context_retrieval_decisions (
	id                uuid PRIMARY KEY,
	workspace_id      uuid NOT NULL,
	context_space_id  uuid NOT NULL,
	graph_id          uuid NOT NULL,
	space_version     bigint NOT NULL,
	graph_version     bigint NOT NULL,
	directive_id      uuid NULL,
	directive_version bigint NULL,
	snapshot_digest   text NOT NULL,
	snapshot_at       timestamptz NOT NULL,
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
	created_at        timestamptz NOT NULL,
	CONSTRAINT fk_ret_ws_space_graph FOREIGN KEY (workspace_id, context_space_id, graph_id)
		REFERENCES context_graphs(workspace_id, context_space_id, id) ON DELETE CASCADE,
	CONSTRAINT fk_ret_directive FOREIGN KEY (context_space_id, directive_id)
		REFERENCES context_directives(context_space_id, id) ON DELETE SET NULL (directive_id)
);
CREATE INDEX IF NOT EXISTS idx_ret_space_time ON context_retrieval_decisions (context_space_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ret_actor_time ON context_retrieval_decisions (actor_id, created_at DESC);

-- 3.10 context_retrieval_items
CREATE TABLE IF NOT EXISTS context_retrieval_items (
	retrieval_id             uuid NOT NULL REFERENCES context_retrieval_decisions(id) ON DELETE CASCADE,
	node_id                  uuid NOT NULL,
	node_version             bigint NOT NULL,
	disposition              text NOT NULL CHECK (disposition IN ('selected','excluded','denied')),
	selection_reason         text NOT NULL CHECK (selection_reason IN (
		'entry_point','explicit_request','always_inherit_rule','global_rule',
		'mandatory_constraint','ancestor_context','relationship_traversal',
		'task_relevance','excluded_policy','not_relevant','archived','auth_denied','token_budget'
	)),
	via_relationship_id      uuid NULL,
	via_relationship_version bigint NULL,
	relevance_score          double precision NULL,
	PRIMARY KEY (retrieval_id, node_id, selection_reason)
);

-- 3.11 context_change_proposals
CREATE TABLE IF NOT EXISTS context_change_proposals (
	id                     uuid PRIMARY KEY,
	workspace_id           uuid NOT NULL,
	context_space_id       uuid NOT NULL,
	graph_id               uuid NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_prop_space_status ON context_change_proposals (context_space_id, status, created_at DESC);
`

const p0TriggerSQL = `
CREATE OR REPLACE FUNCTION enforce_node_directive_invariants()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
	v_parent_dir uuid;
BEGIN
	IF TG_OP = 'DELETE' THEN
		IF OLD.is_master_node AND EXISTS (
			SELECT 1 FROM context_directives WHERE id = OLD.directive_id
		) THEN
			RAISE EXCEPTION 'cannot delete master node % while owning directive % exists', OLD.id, OLD.directive_id
				USING ERRCODE = '23503';
		END IF;
		RETURN OLD;
	END IF;

	IF TG_OP = 'UPDATE' AND OLD.is_master_node THEN
		IF NEW.parent_id IS NOT NULL OR NOT NEW.is_master_node OR NEW.directive_id IS DISTINCT FROM OLD.directive_id THEN
			RAISE EXCEPTION 'master node % cannot be reparented, demoted, or reassigned', OLD.id
				USING ERRCODE = '23514';
		END IF;
	END IF;

	IF NEW.parent_id IS NOT NULL THEN
		SELECT directive_id INTO v_parent_dir
		FROM context_nodes
		WHERE graph_id = NEW.graph_id AND id = NEW.parent_id;

		IF NEW.directive_id IS DISTINCT FROM v_parent_dir THEN
			RAISE EXCEPTION 'node % directive_id (%) must match parent % directive_id (%)',
				NEW.id, NEW.directive_id, NEW.parent_id, v_parent_dir
				USING ERRCODE = '23514';
		END IF;
	END IF;

	IF (NEW.is_master_node OR NEW.parent_id IS NOT NULL) AND EXISTS (
		SELECT 1 FROM context_spaces
		WHERE id = NEW.context_space_id AND global_context_node_id = NEW.id
	) THEN
		RAISE EXCEPTION 'global context root node % must be a non-master root node', NEW.id
			USING ERRCODE = '23514';
	END IF;

	RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_node_directive_invariants ON context_nodes;
CREATE TRIGGER trg_enforce_node_directive_invariants
	BEFORE INSERT OR UPDATE OR DELETE ON context_nodes
	FOR EACH ROW EXECUTE FUNCTION enforce_node_directive_invariants();
`

const p0BackfillNodesSQL = `
UPDATE context_nodes
SET
	content_doc = CASE
		WHEN length(trim(COALESCE(description, ''))) > 0 THEN
			jsonb_build_object(
				'components',
				jsonb_build_array(
					jsonb_build_object(
						'id', gen_random_uuid()::text,
						'type', 'markdown',
						'order', 0,
						'data', jsonb_build_object('body', description)
					)
				)
			)
		ELSE '{"components":[]}'::jsonb
	END,
	content_schema_version = 1,
	content_hash = encode(sha256(convert_to(
		CASE
			WHEN length(trim(COALESCE(description, ''))) > 0 THEN
				jsonb_build_object(
					'components',
					jsonb_build_array(
						jsonb_build_object(
							'id', '00000000-0000-0000-0000-000000000000',
							'type', 'markdown',
							'order', 0,
							'data', jsonb_build_object('body', description)
						)
					)
				)::text
			ELSE '{"components":[]}'
		END,
		'UTF8'
	)), 'hex'),
	summary = COALESCE(NULLIF(summary, ''), left(trim(COALESCE(description, '')), 240))
WHERE content_hash = '';
`

const p0BackfillRevisionsSQL = `
INSERT INTO context_node_revisions (
	id, context_space_id, graph_id, node_id, node_version, graph_version,
	name, node_type, summary, content_doc, content_schema_version, content_hash,
	inheritance_policy, change_category, change_summary, changed_by, changed_by_type, created_at
)
SELECT
	gen_random_uuid(),
	n.context_space_id,
	n.graph_id,
	n.id,
	n.node_version,
	g.graph_version,
	n.name,
	n.node_type,
	n.summary,
	n.content_doc,
	n.content_schema_version,
	n.content_hash,
	n.inheritance_policy,
	'lifecycle',
	'Baseline P0 schema backfill',
	n.created_by,
	n.created_by_type,
	n.created_at
FROM context_nodes n
JOIN context_graphs g ON g.id = n.graph_id
ON CONFLICT (node_id, node_version) DO NOTHING;

INSERT INTO context_provenance_records (
	id, context_space_id, node_id, node_version, origin_type,
	note, actor_id, actor_type, created_at
)
SELECT
	gen_random_uuid(),
	n.context_space_id,
	n.id,
	n.node_version,
	CASE WHEN n.created_by_type = 'agent' THEN 'agent' ELSE 'user' END,
	'Baseline provenance backfill',
	n.created_by,
	n.created_by_type,
	n.created_at
FROM context_nodes n
WHERE NOT EXISTS (
	SELECT 1 FROM context_provenance_records p
	WHERE p.node_id = n.id AND p.node_version = n.node_version
);
`

const p0PostValidationSQL = `
DO $$
DECLARE
	v_nodes bigint;
	v_revs  bigint;
	v_empty bigint;
BEGIN
	SELECT count(*) INTO v_nodes FROM context_nodes;
	SELECT count(*) INTO v_revs  FROM context_node_revisions WHERE node_version = 1;
	SELECT count(*) INTO v_empty FROM context_nodes WHERE content_hash = '';
	IF v_empty > 0 THEN
		RAISE EXCEPTION 'post-backfill validation failed: % context_nodes have empty content_hash', v_empty;
	END IF;
	IF v_nodes > 0 AND v_revs < v_nodes THEN
		RAISE EXCEPTION 'post-backfill validation failed: context_nodes=% but baseline revisions=%', v_nodes, v_revs;
	END IF;
END $$;
`
