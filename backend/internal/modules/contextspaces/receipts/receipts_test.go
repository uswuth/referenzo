package receipts_test

import (
	"context"
	"errors"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/receipts"
	"referenzo/backend/internal/platform/database"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func setupReceiptTestDB(t *testing.T) (*gorm.DB, uuid.UUID, uuid.UUID) {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Fatal("TEST_DATABASE_URL must be set for PostgreSQL tests (never falls back to DATABASE_URL)")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatalf("connect test db: %v", err)
	}
	if err := database.ApplyDeliveryReceiptsSchema(db); err != nil {
		t.Fatalf("apply delivery receipts schema: %v", err)
	}
	now := time.Now().UTC()
	userID := shared.NewID()
	wsID := shared.NewID()
	if err := db.Exec(`INSERT INTO users (id, status, credentials_version, created_at, updated_at) VALUES (?, 'active', 1, ?, ?)`, userID, now, now).Error; err != nil {
		t.Fatalf("seed user: %v", err)
	}
	if err := db.Exec(`INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at) VALUES (?, 'RW WS', ?, '', ?, ?, ?)`, wsID, "rw-ws-"+wsID.String()[24:], userID, now, now).Error; err != nil {
		t.Fatalf("seed workspace: %v", err)
	}
	return db, wsID, shared.NewID()
}

func TestReceiptWriter_ConcurrentIdempotencyAndConflicts(t *testing.T) {
	db, wsID, agentID := setupReceiptTestDB(t)
	w := &receipts.Writer{DB: db}

	now := time.Now().UTC()
	key := "idem-" + shared.NewID().String()
	fp := receipts.ComputeRequestFingerprintV1(receipts.FingerprintInput{
		DeliveryMode: receipts.ModePipeline,
		TaskHash:     "sha256:abc",
		Profile:      "development",
	})
	// Omitted vs defaulted fields must yield identical fingerprint.
	fpDefaulted := receipts.ComputeRequestFingerprintV1(receipts.FingerprintInput{
		DeliveryMode: receipts.ModePipeline,
		TaskHash:     "sha256:abc",
		Profile:      "DEVELOPMENT ",
		MaxHops:      2,
		TokenBudget:  0,
	})
	if fp != fpDefaulted {
		t.Fatalf("fingerprint mismatch on normalized defaults: %s vs %s", fp, fpDefaulted)
	}

	// 1. 8 concurrent inserts with identical key + fingerprint + digest.
	const workers = 8
	ids := make([]uuid.UUID, workers)
	errs := make([]error, workers)
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			res, err := w.Record("corr-conc", receipts.DeliveryReceipt{
				WorkspaceID:        wsID,
				ActorID:            agentID,
				ActorType:          secid.ActorAgent,
				DeliveryMode:       receipts.ModePipeline,
				IdempotencyKey:     &key,
				RequestFingerprint: fp,
				Status:             receipts.StatusCompleted,
				DeliveryDigest:     "sha256:digest-1",
				RecordedAt:         now,
				CompletedAt:        &now,
			})
			ids[idx] = res.ReceiptID
			errs[idx] = err
		}(i)
	}
	wg.Wait()

	canonicalID := ids[0]
	for i := 0; i < workers; i++ {
		if errs[i] != nil {
			t.Fatalf("worker %d unexpected err: %v", i, errs[i])
		}
		if ids[i] == uuid.Nil || ids[i] != canonicalID {
			t.Fatalf("worker %d got mismatched receipt ID: %s vs %s", i, ids[i], canonicalID)
		}
	}
	var count int64
	db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ? AND actor_id = ? AND idempotency_key = ?`, wsID, agentID, key).Scan(&count)
	if count != 1 {
		t.Fatalf("expected exactly 1 row persisted, got %d", count)
	}

	// 2. Same key, different fingerprint -> IDEMPOTENCY_CONFLICT.
	_, err := w.Record("corr-fp", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            agentID,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		IdempotencyKey:     &key,
		RequestFingerprint: "sha256:different-fp",
		Status:             receipts.StatusCompleted,
		DeliveryDigest:     "sha256:digest-1",
		RecordedAt:         now,
		CompletedAt:        &now,
	})
	if !errors.Is(err, receipts.ErrIdempotencyConflict) {
		t.Fatalf("expected ErrIdempotencyConflict, got %v", err)
	}

	// 3. Same key + fingerprint, different digest -> IDEMPOTENCY_RESULT_CHANGED.
	_, err = w.Record("corr-dig", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            agentID,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		IdempotencyKey:     &key,
		RequestFingerprint: fp,
		Status:             receipts.StatusCompleted,
		DeliveryDigest:     "sha256:digest-2-changed",
		RecordedAt:         now,
		CompletedAt:        &now,
	})
	if !errors.Is(err, receipts.ErrIdempotencyResultChanged) {
		t.Fatalf("expected ErrIdempotencyResultChanged, got %v", err)
	}

	// 4. Independent actor with same key inserts its own row cleanly.
	otherAgent := shared.NewID()
	resOther, err := w.Record("corr-other", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            otherAgent,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		IdempotencyKey:     &key,
		RequestFingerprint: fp,
		Status:             receipts.StatusCompleted,
		DeliveryDigest:     "sha256:digest-1",
		RecordedAt:         now,
		CompletedAt:        &now,
	})
	if err != nil || !resOther.Persisted || resOther.ReceiptID == canonicalID {
		t.Fatalf("expected independent actor row persisted, got res=%+v err=%v", resOther, err)
	}

	// 5. Nil idempotency key inserts distinct rows every time.
	r1, err1 := w.Record("corr-nil1", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            agentID,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		RequestFingerprint: fp,
		Status:             receipts.StatusCompleted,
		DeliveryDigest:     "sha256:d",
		RecordedAt:         now,
		CompletedAt:        &now,
	})
	r2, err2 := w.Record("corr-nil2", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            agentID,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		RequestFingerprint: fp,
		Status:             receipts.StatusCompleted,
		DeliveryDigest:     "sha256:d",
		RecordedAt:         now,
		CompletedAt:        &now,
	})
	if err1 != nil || err2 != nil || r1.ReceiptID == r2.ReceiptID {
		t.Fatalf("expected distinct rows for nil idempotency keys, got %v %v %s %s", err1, err2, r1.ReceiptID, r2.ReceiptID)
	}

	// 6. Best-effort DB outage never returns error or claims Persisted=true.
	noDB := &receipts.Writer{DB: nil}
	resOutage, err := noDB.Record("corr-down", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            agentID,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		RequestFingerprint: fp,
		Status:             receipts.StatusCompleted,
		RecordedAt:         now,
		CompletedAt:        &now,
	})
	if err != nil || resOutage.Persisted {
		t.Fatalf("expected best-effort non-fatal Persisted=false on missing DB, got res=%+v err=%v", resOutage, err)
	}
}

func TestReceiptWriter_DetachedContextAndTimeout(t *testing.T) {
	if receipts.DefaultWriteTimeout != 2*time.Second {
		t.Fatalf("expected DefaultWriteTimeout=2s, got %s", receipts.DefaultWriteTimeout)
	}

	db, wsID, agentID := setupReceiptTestDB(t)
	w := &receipts.Writer{DB: db}
	now := time.Now().UTC()
	fp := receipts.ComputeRequestFingerprintV1(receipts.FingerprintInput{
		DeliveryMode: receipts.ModePipeline,
		TaskHash:     "sha256:cancel-test",
		Profile:      "development",
	})

	// 1. Caller cancellation does not prevent receipt persistence (detached context).
	reqCtx, reqCancel := context.WithCancel(context.Background())
	reqCancel()
	if !errors.Is(reqCtx.Err(), context.Canceled) {
		t.Fatal("expected request context to be cancelled before Record call")
	}
	res, err := w.Record("corr-cancel", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            agentID,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		RequestFingerprint: fp,
		Status:             receipts.StatusCancelled,
		ErrorCode:          "CONTEXT_CANCELLED",
		RecordedAt:         now,
		CompletedAt:        nil,
	})
	if err != nil || !res.Persisted || res.ReceiptID == uuid.Nil {
		t.Fatalf("expected detached write to succeed despite cancelled request, got res=%+v err=%v", res, err)
	}
	var gotStatus string
	var gotCompleted *time.Time
	if err := db.Raw(`SELECT status, completed_at FROM context_delivery_receipts WHERE id = ?`, res.ReceiptID).Row().Scan(&gotStatus, &gotCompleted); err != nil {
		t.Fatalf("query persisted cancelled receipt: %v", err)
	}
	if gotStatus != "cancelled" || gotCompleted != nil {
		t.Fatalf("expected status=cancelled and completed_at=NULL, got status=%s completed_at=%v", gotStatus, gotCompleted)
	}

	// 2. Writer's own timeout cancels a blocked write and degrades gracefully (Persisted=false, err=nil).
	timeoutKey := "timeout-" + shared.NewID().String()
	blockerTx := db.Begin()
	if blockerTx.Error != nil {
		t.Fatalf("begin blocker tx: %v", blockerTx.Error)
	}
	defer blockerTx.Rollback()

	if err := blockerTx.Exec(`
		INSERT INTO context_delivery_receipts (
			id, workspace_id, actor_id, actor_type, agent_id, delivery_mode,
			idempotency_key, request_fingerprint_version, request_fingerprint,
			status, recorded_at, completed_at
		) VALUES (?, ?, ?, 'agent', ?, 'pipeline', ?, 'v1', ?, 'completed', ?, ?)
	`, shared.NewID(), wsID, agentID, agentID, timeoutKey, fp, now, now).Error; err != nil {
		t.Fatalf("insert blocking uncommitted row: %v", err)
	}

	wShort := &receipts.Writer{DB: db, Timeout: 150 * time.Millisecond}
	start := time.Now()
	resTimeout, err := wShort.Record("corr-timeout", receipts.DeliveryReceipt{
		WorkspaceID:        wsID,
		ActorID:            agentID,
		ActorType:          secid.ActorAgent,
		DeliveryMode:       receipts.ModePipeline,
		IdempotencyKey:     &timeoutKey,
		RequestFingerprint: fp,
		Status:             receipts.StatusCompleted,
		RecordedAt:         now,
		CompletedAt:        &now,
	})
	elapsed := time.Since(start)
	if err != nil || resTimeout.Persisted {
		t.Fatalf("expected graceful non-fatal timeout (Persisted=false, err=nil), got res=%+v err=%v", resTimeout, err)
	}
	if elapsed < 100*time.Millisecond || elapsed > 1500*time.Millisecond {
		t.Fatalf("expected write to abort near 150ms writer timeout, took %s", elapsed)
	}
}
