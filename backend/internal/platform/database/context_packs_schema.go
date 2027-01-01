package database

import (
	"fmt"

	"gorm.io/gorm"
)

// contextPacksMigrationLockKey is a dedicated PostgreSQL advisory transaction
// lock reserved exclusively for Context Packs (Work Package 1) schema migration.
const contextPacksMigrationLockKey int64 = 7492018364519037

// ApplyContextPacksSchema applies the idempotent, additive PostgreSQL schema for
// Context Packs (Specification v2.2 — Work Package 1) while keeping frozen
// p0_schema.go, observatory_schema.go, and p7_schema.go untouched.
// It must only be invoked explicitly from cmd/migrate or test setup.
func ApplyContextPacksSchema(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("database handle is nil")
	}

	return db.Session(&gorm.Session{PrepareStmt: false}).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", contextPacksMigrationLockKey).Error; err != nil {
			return fmt.Errorf("acquire context packs migration advisory lock: %w", err)
		}

		stmts := []string{
			// 1. Additive unique constraint on context_relationships to allow composite
			//    foreign keys that prove exact (source_node_id, target_node_id) identity.
			`DO $$
			BEGIN
				IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_rel_graph_id_endpoints') THEN
					ALTER TABLE context_relationships
						ADD CONSTRAINT uq_rel_graph_id_endpoints
						UNIQUE (graph_id, id, source_node_id, target_node_id);
				END IF;
			END $$`,

			// 2. context_packs (canonical Pack identity, immutable scope, recipe & counters)
			`CREATE TABLE IF NOT EXISTS context_packs (
				id                       uuid PRIMARY KEY,
				workspace_id             uuid NOT NULL,
				context_space_id         uuid NOT NULL,
				graph_id                 uuid NOT NULL,
				pack_key                 text NOT NULL,
				name                     text NOT NULL,
				description              text NOT NULL DEFAULT '',
				mode                     text NOT NULL DEFAULT 'snapshot',
				status                   text NOT NULL DEFAULT 'active',
				config_version           bigint NOT NULL DEFAULT 1,
				recipe_version           bigint NOT NULL DEFAULT 1,
				current_snapshot_version bigint NOT NULL DEFAULT 0,
				completeness_state       text NOT NULL DEFAULT 'complete',
				recipe_jsonb             jsonb NOT NULL DEFAULT '{}'::jsonb,
				created_by               uuid NOT NULL,
				created_at               timestamptz NOT NULL,
				updated_at               timestamptz NOT NULL,
				archived_at              timestamptz NULL,
				CONSTRAINT fk_pack_ws_space_graph FOREIGN KEY (workspace_id, context_space_id, graph_id)
					REFERENCES context_graphs(workspace_id, context_space_id, id) ON DELETE RESTRICT,
				CONSTRAINT uq_pack_ws_key UNIQUE (workspace_id, pack_key),
				CONSTRAINT uq_pack_space_graph_id UNIQUE (context_space_id, graph_id, id),
				CONSTRAINT ck_pack_mode CHECK (mode IN ('snapshot','live')),
				CONSTRAINT ck_pack_status CHECK (status IN ('active','archived')),
				CONSTRAINT ck_pack_completeness CHECK (completeness_state IN ('complete','incomplete_dependency_depth','incomplete_acknowledged')),
				CONSTRAINT ck_pack_versions CHECK (config_version >= 1 AND recipe_version >= 1 AND current_snapshot_version >= 0)
			)`,
			`CREATE INDEX IF NOT EXISTS idx_pack_space_status ON context_packs (context_space_id, status, updated_at)`,

			// 3. Enforce immutable Pack scope (workspace_id, context_space_id, graph_id, pack_key, created_by)
			`CREATE OR REPLACE FUNCTION rfz_prevent_context_pack_scope_change() RETURNS trigger AS $$
			BEGIN
				IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
					OR NEW.context_space_id IS DISTINCT FROM OLD.context_space_id
					OR NEW.graph_id IS DISTINCT FROM OLD.graph_id
					OR NEW.pack_key IS DISTINCT FROM OLD.pack_key
					OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
					RAISE EXCEPTION 'context_packs scope (workspace_id, context_space_id, graph_id, pack_key, created_by) is immutable';
				END IF;
				RETURN NEW;
			END;
			$$ LANGUAGE plpgsql`,
			`DROP TRIGGER IF EXISTS trg_context_pack_immutable_scope ON context_packs`,
			`CREATE TRIGGER trg_context_pack_immutable_scope
				BEFORE UPDATE ON context_packs
				FOR EACH ROW EXECUTE FUNCTION rfz_prevent_context_pack_scope_change()`,

			// 4. context_pack_versions (immutable snapshots ONLY — zero rows for Live reads)
			`CREATE TABLE IF NOT EXISTS context_pack_versions (
				id                        uuid PRIMARY KEY,
				pack_id                   uuid NOT NULL,
				context_space_id          uuid NOT NULL,
				graph_id                  uuid NOT NULL,
				snapshot_version          bigint NOT NULL,
				graph_version             bigint NOT NULL,
				space_version             bigint NOT NULL,
				authority_epoch           bigint NOT NULL DEFAULT 1,
				sync_revision             bigint NOT NULL DEFAULT 0,
				completeness_state        text NOT NULL,
				canonical_snapshot_digest text NOT NULL,
				payload_jsonb             jsonb NOT NULL,
				token_estimate_jsonb      jsonb NOT NULL DEFAULT '{}'::jsonb,
				created_by                uuid NOT NULL,
				created_at                timestamptz NOT NULL,
				CONSTRAINT fk_pack_ver_pack_scope FOREIGN KEY (context_space_id, graph_id, pack_id)
					REFERENCES context_packs(context_space_id, graph_id, id) ON DELETE RESTRICT,
				CONSTRAINT uq_pack_ver_scope_id UNIQUE (context_space_id, graph_id, id),
				CONSTRAINT uq_pack_ver_num UNIQUE (pack_id, snapshot_version),
				CONSTRAINT ck_pack_ver_num CHECK (snapshot_version >= 1),
				CONSTRAINT ck_pack_ver_graph_space CHECK (graph_version >= 1 AND space_version >= 1),
				CONSTRAINT ck_pack_ver_epoch_sync CHECK (authority_epoch >= 1 AND sync_revision >= 0),
				CONSTRAINT ck_pack_ver_completeness CHECK (completeness_state IN ('complete','incomplete_dependency_depth','incomplete_acknowledged'))
			)`,

			// 5. Enforce immutable snapshot rows (reject UPDATE and DELETE on context_pack_versions)
			`CREATE OR REPLACE FUNCTION rfz_prevent_context_pack_version_mutation() RETURNS trigger AS $$
			BEGIN
				RAISE EXCEPTION 'context_pack_versions rows are immutable and cannot be modified or deleted';
			END;
			$$ LANGUAGE plpgsql`,
			`DROP TRIGGER IF EXISTS trg_context_pack_versions_immutable ON context_pack_versions`,
			`CREATE TRIGGER trg_context_pack_versions_immutable
				BEFORE UPDATE OR DELETE ON context_pack_versions
				FOR EACH ROW EXECUTE FUNCTION rfz_prevent_context_pack_version_mutation()`,

			// 6. context_pack_node_refs
			`CREATE TABLE IF NOT EXISTS context_pack_node_refs (
				pack_version_id          uuid NOT NULL,
				context_space_id         uuid NOT NULL,
				graph_id                 uuid NOT NULL,
				directive_id             uuid NOT NULL,
				node_id                  uuid NOT NULL,
				saved_node_version       bigint NOT NULL,
				saved_content_hash       text NOT NULL,
				saved_status             text NOT NULL,
				saved_verification_state text NOT NULL,
				selection_reason         text NOT NULL,
				via_relationship_id      uuid NULL,
				depth                    integer NOT NULL DEFAULT 0,
				PRIMARY KEY (pack_version_id, node_id),
				CONSTRAINT uq_pack_node_ref_scope UNIQUE (pack_version_id, graph_id, node_id),
				CONSTRAINT fk_pack_node_ref_ver FOREIGN KEY (context_space_id, graph_id, pack_version_id)
					REFERENCES context_pack_versions(context_space_id, graph_id, id) ON DELETE RESTRICT,
				CONSTRAINT fk_pack_node_ref_node FOREIGN KEY (graph_id, directive_id, node_id)
					REFERENCES context_nodes(graph_id, directive_id, id) ON DELETE RESTRICT,
				CONSTRAINT ck_pack_node_ref_depth CHECK (depth >= 0)
			)`,
			`CREATE INDEX IF NOT EXISTS idx_pack_node_ref_node ON context_pack_node_refs (node_id)`,

			// 7. context_pack_relationship_refs (exact endpoint identity enforced by PG)
			`CREATE TABLE IF NOT EXISTS context_pack_relationship_refs (
				pack_version_id            uuid NOT NULL,
				context_space_id           uuid NOT NULL,
				graph_id                   uuid NOT NULL,
				relationship_id            uuid NOT NULL,
				source_node_id             uuid NOT NULL,
				target_node_id             uuid NOT NULL,
				relationship_type          text NOT NULL,
				saved_relationship_version bigint NOT NULL,
				saved_status               text NOT NULL DEFAULT 'active',
				PRIMARY KEY (pack_version_id, relationship_id),
				CONSTRAINT fk_pack_rel_ref_ver FOREIGN KEY (context_space_id, graph_id, pack_version_id)
					REFERENCES context_pack_versions(context_space_id, graph_id, id) ON DELETE RESTRICT,
				CONSTRAINT fk_pack_rel_ref_canonical FOREIGN KEY (graph_id, relationship_id, source_node_id, target_node_id)
					REFERENCES context_relationships(graph_id, id, source_node_id, target_node_id) ON DELETE RESTRICT,
				CONSTRAINT fk_pack_rel_ref_source FOREIGN KEY (pack_version_id, graph_id, source_node_id)
					REFERENCES context_pack_node_refs(pack_version_id, graph_id, node_id) ON DELETE RESTRICT,
				CONSTRAINT fk_pack_rel_ref_target FOREIGN KEY (pack_version_id, graph_id, target_node_id)
					REFERENCES context_pack_node_refs(pack_version_id, graph_id, node_id) ON DELETE RESTRICT,
				CONSTRAINT ck_pack_rel_ref_ver CHECK (saved_relationship_version >= 1)
			)`,

			// 8. context_pack_asset_refs (Space-owned, Node-linked authorization model)
			`CREATE TABLE IF NOT EXISTS context_pack_asset_refs (
				pack_version_id       uuid NOT NULL,
				context_space_id      uuid NOT NULL,
				graph_id              uuid NOT NULL,
				asset_id              uuid NOT NULL,
				node_id               uuid NOT NULL,
				component_id          uuid NOT NULL,
				saved_asset_version   bigint NOT NULL,
				saved_sha256_checksum text NOT NULL,
				saved_status          text NOT NULL,
				PRIMARY KEY (pack_version_id, asset_id, node_id, component_id),
				CONSTRAINT fk_pack_asset_ref_ver FOREIGN KEY (context_space_id, graph_id, pack_version_id)
					REFERENCES context_pack_versions(context_space_id, graph_id, id) ON DELETE RESTRICT,
				CONSTRAINT fk_pack_asset_ref_asset FOREIGN KEY (context_space_id, asset_id)
					REFERENCES context_assets(context_space_id, id) ON DELETE RESTRICT,
				CONSTRAINT fk_pack_asset_ref_node FOREIGN KEY (pack_version_id, graph_id, node_id)
					REFERENCES context_pack_node_refs(pack_version_id, graph_id, node_id) ON DELETE RESTRICT,
				CONSTRAINT ck_pack_asset_ref_ver CHECK (saved_asset_version >= 1)
			)`,
			`CREATE INDEX IF NOT EXISTS idx_pack_asset_ref_asset ON context_pack_asset_refs (asset_id)`,

			// 9. context_pack_directive_refs
			`CREATE TABLE IF NOT EXISTS context_pack_directive_refs (
				pack_version_id         uuid NOT NULL,
				context_space_id        uuid NOT NULL,
				graph_id                uuid NOT NULL,
				directive_id            uuid NOT NULL,
				saved_directive_version bigint NOT NULL,
				saved_directive_status  text NOT NULL,
				PRIMARY KEY (pack_version_id, directive_id),
				CONSTRAINT fk_pack_dir_ref_ver FOREIGN KEY (context_space_id, graph_id, pack_version_id)
					REFERENCES context_pack_versions(context_space_id, graph_id, id) ON DELETE RESTRICT,
				CONSTRAINT fk_pack_dir_ref_dir FOREIGN KEY (graph_id, directive_id)
					REFERENCES context_directives(graph_id, id) ON DELETE RESTRICT,
				CONSTRAINT ck_pack_dir_ref_ver CHECK (saved_directive_version >= 1)
			)`,
		}

		for _, stmt := range stmts {
			if err := tx.Exec(stmt).Error; err != nil {
				return fmt.Errorf("apply context packs schema statement: %w", err)
			}
		}
		return nil
	})
}

// RollbackContextPacksSchema drops the Context Packs tables, triggers, functions,
// and the additive uq_rel_graph_id_endpoints constraint in reverse dependency order.
// Intended strictly for explicit operational rollbacks or migration round-trip tests.
func RollbackContextPacksSchema(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("database handle is nil")
	}

	return db.Session(&gorm.Session{PrepareStmt: false}).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", contextPacksMigrationLockKey).Error; err != nil {
			return fmt.Errorf("acquire context packs rollback advisory lock: %w", err)
		}

		stmts := []string{
			`DROP TABLE IF EXISTS context_pack_directive_refs`,
			`DROP TABLE IF EXISTS context_pack_asset_refs`,
			`DROP TABLE IF EXISTS context_pack_relationship_refs`,
			`DROP TABLE IF EXISTS context_pack_node_refs`,
			`DROP TRIGGER IF EXISTS trg_context_pack_versions_immutable ON context_pack_versions`,
			`DROP TABLE IF EXISTS context_pack_versions`,
			`DROP FUNCTION IF EXISTS rfz_prevent_context_pack_version_mutation()`,
			`DROP TRIGGER IF EXISTS trg_context_pack_immutable_scope ON context_packs`,
			`DROP TABLE IF EXISTS context_packs`,
			`DROP FUNCTION IF EXISTS rfz_prevent_context_pack_scope_change()`,
			`ALTER TABLE context_relationships DROP CONSTRAINT IF EXISTS uq_rel_graph_id_endpoints`,
		}
		for _, stmt := range stmts {
			if err := tx.Exec(stmt).Error; err != nil {
				return fmt.Errorf("rollback context packs schema statement: %w", err)
			}
		}
		return nil
	})
}
