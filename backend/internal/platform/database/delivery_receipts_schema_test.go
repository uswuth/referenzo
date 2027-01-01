package database_test

import (
	"os"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"referenzo/backend/internal/platform/database"
	"referenzo/backend/internal/shared"
)

func TestDeliveryReceiptsSchema_ConstraintsTriggerFKAndRollback(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Fatal("TEST_DATABASE_URL must be set for PostgreSQL tests (never falls back to DATABASE_URL)")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatalf("connect test db: %v", err)
	}

	// Idempotent apply.
	if err := database.ApplyDeliveryReceiptsSchema(db); err != nil {
		t.Fatalf("first apply failed: %v", err)
	}
	if err := database.ApplyDeliveryReceiptsSchema(db); err != nil {
		t.Fatalf("idempotent re-apply failed: %v", err)
	}

	now := time.Now().UTC()
	userID := shared.NewID()
	wsID := shared.NewID()
	spID := shared.NewID()
	gID := shared.NewID()
	agentID := shared.NewID()

	if err := db.Exec(`INSERT INTO users (id, status, credentials_version, created_at, updated_at) VALUES (?, 'active', 1, ?, ?)`, userID, now, now).Error; err != nil {
		t.Fatalf("seed user: %v", err)
	}
	if err := db.Exec(`INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at) VALUES (?, 'Rec WS', ?, '', ?, ?, ?)`, wsID, "rec-ws-"+wsID.String()[24:], userID, now, now).Error; err != nil {
		t.Fatalf("seed workspace: %v", err)
	}
	if err := db.Exec(`INSERT INTO context_spaces (id, workspace_id, name, slug, description, status, space_version, created_by, created_at, updated_at) VALUES (?, ?, 'Rec SP', ?, '', 'active', 1, ?, ?, ?)`, spID, wsID, "rec-sp-"+spID.String()[24:], userID, now, now).Error; err != nil {
		t.Fatalf("seed space: %v", err)
	}
	if err := db.Exec(`INSERT INTO context_graphs (id, workspace_id, context_space_id, graph_version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`, gID, wsID, spID, now, now).Error; err != nil {
		t.Fatalf("seed graph: %v", err)
	}

	// 1. Valid pipeline completed receipt inserts cleanly.
	recID := shared.NewID()
	if err := db.Exec(`
		INSERT INTO context_delivery_receipts (
			id, workspace_id, context_space_id, graph_id, graph_version, space_version,
			actor_id, actor_type, agent_id, delivery_mode, idempotency_key,
			request_fingerprint, status, delivery_digest, recorded_at, completed_at, duration_ms
		) VALUES (?, ?, ?, ?, 1, 1, ?, 'agent', ?, 'pipeline', 'k1', 'sha256:fp1', 'completed', 'sha256:d1', ?, ?, 12)
	`, recID, wsID, spID, gID, agentID, agentID, now, now).Error; err != nil {
		t.Fatalf("insert valid receipt: %v", err)
	}

	// 2. Append-only trigger rejects mutating status/digest/etc.
	if err := db.Exec(`UPDATE context_delivery_receipts SET status = 'failed' WHERE id = ?`, recID).Error; err == nil {
		t.Fatal("expected trigger to reject status mutation")
	}

	// 3. Append-only trigger allows acknowledged_at NULL -> timestamp ONLY.
	if err := db.Exec(`UPDATE context_delivery_receipts SET acknowledged_at = ? WHERE id = ?`, now, recID).Error; err != nil {
		t.Fatalf("expected acknowledged_at NULL -> timestamp to succeed: %v", err)
	}

	// 4. Append-only trigger rejects overwriting or clearing acknowledged_at.
	if err := db.Exec(`UPDATE context_delivery_receipts SET acknowledged_at = NULL WHERE id = ?`, recID).Error; err == nil {
		t.Fatal("expected trigger to reject clearing acknowledged_at")
	}

	// 5. Check constraints reject invalid combinations.
	if err := db.Exec(`
		INSERT INTO context_delivery_receipts (
			id, workspace_id, actor_id, actor_type, agent_id, delivery_mode,
			request_fingerprint, status, recorded_at, completed_at
		) VALUES (?, ?, ?, 'agent', ?, 'pipeline', 'sha256:fp', 'cancelled', ?, ?)
	`, shared.NewID(), wsID, agentID, agentID, now, now).Error; err == nil {
		t.Fatal("expected CHECK to reject cancelled row with non-null completed_at")
	}
	if err := db.Exec(`
		INSERT INTO context_delivery_receipts (
			id, workspace_id, actor_id, actor_type, agent_id, delivery_mode,
			request_fingerprint, status, recorded_at
		) VALUES (?, ?, ?, 'admin', ?, 'pipeline', 'sha256:fp', 'failed', ?)
	`, shared.NewID(), wsID, userID, userID, now).Error; err == nil {
		t.Fatal("expected CHECK to reject admin row with non-null agent_id")
	}
	if err := db.Exec(`
		INSERT INTO context_delivery_receipts (
			id, workspace_id, actor_id, actor_type, agent_id, delivery_mode,
			request_fingerprint, status, error_code, recorded_at
		) VALUES (?, ?, ?, 'agent', ?, 'pipeline', 'sha256:fp', 'failed', 'RAW_SECRET_LEAK', ?)
	`, shared.NewID(), wsID, agentID, agentID, now).Error; err == nil {
		t.Fatal("expected CHECK to reject non-allowlisted error_code")
	}

	// 6. Rollback removes all P1-F database objects cleanly, then re-apply leaves DB ready.
	if err := database.RollbackDeliveryReceiptsSchema(db); err != nil {
		t.Fatalf("rollback failed: %v", err)
	}
	var exists bool
	if err := db.Raw(`SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'context_delivery_receipts')`).Scan(&exists).Error; err != nil {
		t.Fatalf("check table dropped: %v", err)
	}
	if exists {
		t.Fatal("expected context_delivery_receipts dropped after rollback")
	}
	if err := database.ApplyDeliveryReceiptsSchema(db); err != nil {
		t.Fatalf("re-apply after rollback failed: %v", err)
	}
}
