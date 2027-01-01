package database

import (
	"fmt"

	"gorm.io/gorm"
)

const deliveryReceiptsAdvisoryLockKey int64 = 7492018364519038

// ApplyDeliveryReceiptsSchema applies the idempotent P1-F schema for
// context_delivery_receipts (table, composite FKs, CHECK constraints,
// strict append-only acknowledgement trigger, and 4 V1 indexes).
//
// Invoke explicitly from cmd/migrate or tests, never implicitly on server startup.
func ApplyDeliveryReceiptsSchema(db *gorm.DB) error {
	steps := []struct {
		name string
		sql  string
	}{
		{
			name: "create_context_delivery_receipts",
			sql: `
			CREATE TABLE IF NOT EXISTS context_delivery_receipts (
				id                          uuid PRIMARY KEY,
				workspace_id                uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
				context_space_id            uuid,
				graph_id                    uuid,
				graph_version               bigint,
				space_version               bigint,
				actor_id                    uuid NOT NULL,
				actor_type                  text NOT NULL,
				agent_id                    uuid,
				delivery_mode               text NOT NULL,
				pack_id                     uuid,
				snapshot_version            bigint,
				idempotency_key             text,
				request_fingerprint_version text NOT NULL DEFAULT 'v1',
				request_fingerprint         text NOT NULL,
				status                      text NOT NULL,
				error_code                  text NOT NULL DEFAULT '',
				task_hash                   text NOT NULL DEFAULT '',
				task_hash_algo              text NOT NULL DEFAULT '',
				discovery_method            text NOT NULL DEFAULT '',
				profile_used                text NOT NULL DEFAULT '',
				profile_source              text NOT NULL DEFAULT '',
				recommended_scope           text NOT NULL DEFAULT '',
				completeness_state          text NOT NULL DEFAULT '',
				budget_requested            integer NOT NULL DEFAULT 0,
				budget_estimated            integer NOT NULL DEFAULT 0,
				budget_exceeded             boolean NOT NULL DEFAULT false,
				budget_trimmed              boolean NOT NULL DEFAULT false,
				estimator_version           text NOT NULL DEFAULT 'v1',
				filtered                    boolean NOT NULL DEFAULT false,
				removed_budget_count        integer NOT NULL DEFAULT 0,
				delivered_node_count        integer NOT NULL DEFAULT 0,
				delivered_rel_count         integer NOT NULL DEFAULT 0,
				digest_version              text NOT NULL DEFAULT 'v1',
				delivery_digest             text NOT NULL DEFAULT '',
				discovery_trace_json        jsonb NOT NULL DEFAULT '[]'::jsonb,
				recorded_at                 timestamptz NOT NULL,
				completed_at                timestamptz,
				acknowledged_at             timestamptz,
				duration_ms                 integer NOT NULL DEFAULT 0,

				CONSTRAINT fk_receipt_space FOREIGN KEY (workspace_id, context_space_id)
					REFERENCES context_spaces (workspace_id, id) ON DELETE SET NULL (context_space_id),
				CONSTRAINT fk_receipt_graph FOREIGN KEY (workspace_id, context_space_id, graph_id)
					REFERENCES context_graphs (workspace_id, context_space_id, id) ON DELETE SET NULL (context_space_id, graph_id),
				CONSTRAINT fk_receipt_pack FOREIGN KEY (context_space_id, graph_id, pack_id)
					REFERENCES context_packs (context_space_id, graph_id, id) ON DELETE SET NULL (pack_id),

				CONSTRAINT ck_receipt_actor_type CHECK (actor_type IN ('admin', 'agent', 'collaborator')),
				CONSTRAINT ck_receipt_actor_agent_match CHECK (
					(actor_type = 'agent' AND agent_id = actor_id) OR
					(actor_type <> 'agent' AND agent_id IS NULL)
				),
				CONSTRAINT ck_receipt_status CHECK (status IN ('completed', 'no_match', 'cancelled', 'failed')),
				CONSTRAINT ck_receipt_completed_at CHECK (
					(status IN ('completed', 'no_match') AND completed_at IS NOT NULL) OR
					(status IN ('cancelled', 'failed') AND completed_at IS NULL)
				),
				CONSTRAINT ck_receipt_mode CHECK (delivery_mode IN ('pipeline', 'pack_snapshot', 'pack_live')),
				CONSTRAINT ck_receipt_mode_pack_fields CHECK (
					(delivery_mode = 'pipeline'      AND pack_id IS NULL AND snapshot_version IS NULL) OR
					(delivery_mode = 'pack_live'     AND snapshot_version IS NULL) OR
					(delivery_mode = 'pack_snapshot' AND (pack_id IS NULL OR snapshot_version IS NOT NULL))
				),
				CONSTRAINT ck_receipt_budget_nonneg CHECK (budget_requested >= 0 AND budget_estimated >= 0),
				CONSTRAINT ck_receipt_counts_nonneg CHECK (
					removed_budget_count >= 0 AND delivered_node_count >= 0 AND delivered_rel_count >= 0
				),
				CONSTRAINT ck_receipt_duration_nonneg CHECK (duration_ms >= 0),
				CONSTRAINT ck_receipt_trace_array CHECK (
					jsonb_typeof(discovery_trace_json) = 'array' AND
					jsonb_array_length(discovery_trace_json) <= 50 AND
					pg_column_size(discovery_trace_json) <= 32768
				),
				CONSTRAINT ck_receipt_error_code CHECK (
					error_code IN ('', 'NO_CONFIDENT_CONTEXT_MATCH', 'CONTEXT_CANCELLED', 'VALIDATION_ERROR',
					               'NOT_FOUND', 'INTERNAL_ERROR', 'IDEMPOTENCY_CONFLICT', 'IDEMPOTENCY_RESULT_CHANGED')
				)
			);
			`,
		},
		{
			name: "create_v1_indexes",
			sql: `
			CREATE INDEX IF NOT EXISTS idx_receipts_ws_recorded
				ON context_delivery_receipts (workspace_id, recorded_at DESC, id DESC);
			CREATE INDEX IF NOT EXISTS idx_receipts_ws_actor_recorded
				ON context_delivery_receipts (workspace_id, actor_id, recorded_at DESC);
			CREATE INDEX IF NOT EXISTS idx_receipts_ws_status_recorded
				ON context_delivery_receipts (workspace_id, status, recorded_at DESC);
			CREATE UNIQUE INDEX IF NOT EXISTS uq_receipts_ws_actor_idempotency
				ON context_delivery_receipts (workspace_id, actor_id, idempotency_key)
				WHERE idempotency_key IS NOT NULL;
			`,
		},
		{
			name: "create_append_only_trigger",
			sql: `
			CREATE OR REPLACE FUNCTION enforce_context_delivery_receipt_immutable()
			RETURNS trigger AS $$
			BEGIN
				IF OLD.acknowledged_at IS NULL AND NEW.acknowledged_at IS NOT NULL THEN
					IF (to_jsonb(NEW) - 'acknowledged_at') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'acknowledged_at') THEN
						RETURN NEW;
					END IF;
				END IF;
				IF pg_trigger_depth() > 1 THEN
					IF (to_jsonb(NEW) - ARRAY['context_space_id','graph_id','pack_id']) IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['context_space_id','graph_id','pack_id'])
					   AND (NEW.context_space_id IS NULL OR NEW.context_space_id IS NOT DISTINCT FROM OLD.context_space_id)
					   AND (NEW.graph_id IS NULL OR NEW.graph_id IS NOT DISTINCT FROM OLD.graph_id)
					   AND (NEW.pack_id IS NULL OR NEW.pack_id IS NOT DISTINCT FROM OLD.pack_id) THEN
						RETURN NEW;
					END IF;
				END IF;
				RAISE EXCEPTION 'context_delivery_receipts rows are append-only; only acknowledged_at NULL -> timestamp is permitted';
			END;
			$$ LANGUAGE plpgsql;

			DROP TRIGGER IF EXISTS trg_context_delivery_receipts_immutable ON context_delivery_receipts;
			CREATE TRIGGER trg_context_delivery_receipts_immutable
				BEFORE UPDATE ON context_delivery_receipts
				FOR EACH ROW
				EXECUTE FUNCTION enforce_context_delivery_receipt_immutable();
			`,
		},
		{
			name: "sync_mode_pack_fields_constraint",
			sql: `
			ALTER TABLE context_delivery_receipts DROP CONSTRAINT IF EXISTS ck_receipt_mode_pack_fields;
			ALTER TABLE context_delivery_receipts ADD CONSTRAINT ck_receipt_mode_pack_fields CHECK (
				(delivery_mode = 'pipeline'      AND pack_id IS NULL AND snapshot_version IS NULL) OR
				(delivery_mode = 'pack_live'     AND snapshot_version IS NULL) OR
				(delivery_mode = 'pack_snapshot' AND (pack_id IS NULL OR snapshot_version IS NOT NULL))
			);
			`,
		},
	}

	return db.Session(&gorm.Session{PrepareStmt: false}).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", deliveryReceiptsAdvisoryLockKey).Error; err != nil {
			return fmt.Errorf("acquire delivery receipts schema lock: %w", err)
		}
		for _, step := range steps {
			for _, stmt := range splitSQLStatements(step.sql) {
				if err := tx.Exec(stmt).Error; err != nil {
					return fmt.Errorf("delivery receipts schema step %s failed: %w", step.name, err)
				}
			}
		}
		return nil
	})
}

// RollbackDeliveryReceiptsSchema removes all P1-F database objects cleanly in
// reverse dependency order.
func RollbackDeliveryReceiptsSchema(db *gorm.DB) error {
	return db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", deliveryReceiptsAdvisoryLockKey).Error; err != nil {
			return fmt.Errorf("acquire delivery receipts rollback lock: %w", err)
		}
		stmts := []string{
			`DROP TRIGGER IF EXISTS trg_context_delivery_receipts_immutable ON context_delivery_receipts;`,
			`DROP FUNCTION IF EXISTS enforce_context_delivery_receipt_immutable();`,
			`DROP TABLE IF EXISTS context_delivery_receipts;`,
		}
		for _, s := range stmts {
			if err := tx.Exec(s).Error; err != nil {
				return fmt.Errorf("delivery receipts rollback failed: %w", err)
			}
		}
		return nil
	})
}
