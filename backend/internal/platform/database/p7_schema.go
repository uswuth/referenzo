package database

import (
	"fmt"

	"gorm.io/gorm"
)

// p7MigrationLockKey is a stable, application-dedicated PostgreSQL advisory
// transaction lock reserved exclusively for P7 schema additions.
const p7MigrationLockKey int64 = 7492018364519029

// ApplyP7Schema applies additive, idempotent P7 PostgreSQL schema updates
// (nullable payload_hash on context_change_proposals for idempotency mismatch
// detection) while keeping p0_schema.go and observatory_schema.go frozen.
// It must only be invoked explicitly from cmd/migrate or test setup.
func ApplyP7Schema(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("database handle is nil")
	}

	return db.Session(&gorm.Session{PrepareStmt: false}).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(?)", p7MigrationLockKey).Error; err != nil {
			return fmt.Errorf("acquire P7 migration advisory lock: %w", err)
		}

		stmts := []string{
			`ALTER TABLE context_change_proposals ADD COLUMN IF NOT EXISTS payload_hash text`,
			// Allow ON DELETE SET NULL on target_* FKs once a proposal is resolved
			// (e.g. approving a relationship/delete proposal deletes the target row,
			// which sets target_relationship_id = NULL on the proposal row itself).
			`ALTER TABLE context_change_proposals DROP CONSTRAINT IF EXISTS ck_prop_kind_op_target`,
			`ALTER TABLE context_change_proposals ADD CONSTRAINT ck_prop_kind_op_target CHECK (
				status IN ('approved','rejected','cancelled','expired')
				OR (operation = 'create'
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
			)`,
		}
		for _, stmt := range stmts {
			if err := tx.Exec(stmt).Error; err != nil {
				return fmt.Errorf("apply P7 schema statement: %w", err)
			}
		}
		return nil
	})
}
