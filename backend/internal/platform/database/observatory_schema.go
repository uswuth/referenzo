package database

import (
	"fmt"

	"gorm.io/gorm"
)

// observatoryMigrationLockKey is a stable, application-dedicated PostgreSQL
// advisory lock key serializing Observatory schema expansion inside a transaction.
const observatoryMigrationLockKey int64 = 7492018364519028

// ApplyObservatoryContextSpaceSchema adds the optional, workspace-scoped
// context_space_id foreign keys (PostgreSQL 15+ column-specific
// ON DELETE SET NULL (context_space_id) so workspace_id is never cleared) and
// partial indexes for Context-Space-scoped Observatory queries.
//
// Existing project_id columns remain untouched during Step 1 (Expand).
// This helper must only be invoked explicitly via cmd/migrate or test setup.
func ApplyObservatoryContextSpaceSchema(db *gorm.DB) error {
	return db.Session(&gorm.Session{PrepareStmt: false}).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", observatoryMigrationLockKey).Error; err != nil {
			return fmt.Errorf("observatory schema advisory lock failed: %w", err)
		}
		for _, stmt := range splitSQLStatements(observatoryContextSpaceSQL) {
			if err := tx.Exec(stmt).Error; err != nil {
				return fmt.Errorf("observatory context_space_id schema step failed: %w", err)
			}
		}
		return nil
	})
}

const observatoryContextSpaceSQL = `
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'mcp_agent_connections'
	) AND EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'context_spaces'
	) THEN
		IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_mcp_conn_ws_space') THEN
			ALTER TABLE mcp_agent_connections
				ADD CONSTRAINT fk_mcp_conn_ws_space
				FOREIGN KEY (workspace_id, context_space_id)
				REFERENCES context_spaces (workspace_id, id)
				ON DELETE SET NULL (context_space_id);
		END IF;
	END IF;

	IF EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'mcp_request_events'
	) AND EXISTS (
		SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'context_spaces'
	) THEN
		IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_mcp_req_ws_space') THEN
			ALTER TABLE mcp_request_events
				ADD CONSTRAINT fk_mcp_req_ws_space
				FOREIGN KEY (workspace_id, context_space_id)
				REFERENCES context_spaces (workspace_id, id)
				ON DELETE SET NULL (context_space_id);
		END IF;
		IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_mcp_req_space_requires_ws') THEN
			ALTER TABLE mcp_request_events
				ADD CONSTRAINT ck_mcp_req_space_requires_ws
				CHECK (context_space_id IS NULL OR workspace_id IS NOT NULL);
		END IF;
	END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_mcp_conn_ws_space_time
	ON mcp_agent_connections (workspace_id, context_space_id, connected_at DESC)
	WHERE context_space_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mcp_req_ws_space_time
	ON mcp_request_events (workspace_id, context_space_id, started_at DESC)
	WHERE context_space_id IS NOT NULL;
`
