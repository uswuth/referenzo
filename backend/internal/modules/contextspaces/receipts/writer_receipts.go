package receipts

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

// Writer implements ReceiptWriter using atomic PostgreSQL ON CONFLICT
// idempotency inside a bounded, detached write context (never reusing any
// caller read-only snapshot transaction).
type Writer struct {
	DB      *gorm.DB `di.inject:"platform.database"`
	Timeout time.Duration
}

// Record persists rec atomically.
//
// Returns:
//   - (ReceiptID, nil) with Persisted=true on fresh insert or valid idempotent reuse
//   - (existingID, ErrIdempotencyConflict) on same key with different request_fingerprint
//   - (existingID, ErrIdempotencyResultChanged) on same key+fingerprint with different delivery_digest
//   - (uuid.Nil, ErrInvalidReceipt) on malformed receipt metadata
//   - (uuid.Nil, nil) with Persisted=false on transient DB outage (best-effort non-fatal; logged)
func (w *Writer) Record(correlationID string, rec DeliveryReceipt) (RecordResult, error) {
	if w == nil || w.DB == nil {
		log.Printf("receipt_persist_skipped correlation_id=%s reason=missing_db", sanitizeLogVal(correlationID))
		return RecordResult{Persisted: false}, nil
	}

	if rec.ID == uuid.Nil {
		rec.ID = shared.NewID()
	}
	if rec.RequestFingerprintVersion == "" {
		rec.RequestFingerprintVersion = RequestFingerprintVersionV1
	}
	if rec.DigestVersion == "" {
		rec.DigestVersion = DigestVersionV1
	}
	if rec.EstimatorVersion == "" {
		rec.EstimatorVersion = "v1"
	}
	if rec.RecordedAt.IsZero() {
		rec.RecordedAt = time.Now().UTC()
	}
	if rec.ActorType == secid.ActorAgent && rec.AgentID == nil {
		aid := rec.ActorID
		rec.AgentID = &aid
	}
	if rec.WorkspaceID == uuid.Nil || rec.ActorID == uuid.Nil || strings.TrimSpace(rec.RequestFingerprint) == "" {
		return RecordResult{}, ErrInvalidReceipt
	}

	// Enforce bounded discovery trace array (max 50 entries, <= 32768 bytes).
	trace := rec.DiscoveryTrace
	if len(trace) > MaxTraceEntries {
		trace = trace[:MaxTraceEntries]
	}
	if trace == nil {
		trace = []TraceEntry{}
	}
	traceBytes, err := json.Marshal(trace)
	if err != nil {
		traceBytes = []byte("[]")
	}
	for len(traceBytes) > MaxTraceBytes && len(trace) > 0 {
		trace = trace[:len(trace)-1]
		traceBytes, _ = json.Marshal(trace)
	}
	if len(traceBytes) > MaxTraceBytes {
		traceBytes = []byte("[]")
	}

	timeout := w.Timeout
	if timeout <= 0 {
		timeout = DefaultWriteTimeout
	}
	// Fresh detached context: carries NO request auth or cancellation values.
	ctxWrite, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	sqlDB, err := w.DB.DB()
	if err != nil {
		log.Printf("receipt_persist_failed correlation_id=%s status=%s err=db_handle_unavailable",
			sanitizeLogVal(correlationID), rec.Status)
		return RecordResult{Persisted: false}, nil
	}

	var insertedID uuid.UUID
	scanErr := sqlDB.QueryRowContext(ctxWrite, `
		INSERT INTO context_delivery_receipts (
			id, workspace_id, context_space_id, graph_id, graph_version, space_version,
			actor_id, actor_type, agent_id, delivery_mode, pack_id, snapshot_version,
			idempotency_key, request_fingerprint_version, request_fingerprint,
			status, error_code, task_hash, task_hash_algo, discovery_method,
			profile_used, profile_source, recommended_scope, completeness_state,
			budget_requested, budget_estimated, budget_exceeded, budget_trimmed,
			estimator_version, filtered, removed_budget_count,
			delivered_node_count, delivered_rel_count, digest_version,
			delivery_digest, discovery_trace_json, recorded_at, completed_at, duration_ms
		) VALUES (
			$1,$2,$3,$4,$5,$6,
			$7,$8,$9,$10,$11,$12,
			$13,$14,$15,
			$16,$17,$18,$19,$20,
			$21,$22,$23,$24,
			$25,$26,$27,$28,
			$29,$30,$31,
			$32,$33,$34,
			$35,$36::jsonb,$37,$38,$39
		)
		ON CONFLICT (workspace_id, actor_id, idempotency_key)
		WHERE idempotency_key IS NOT NULL
		DO NOTHING
		RETURNING id
	`,
		rec.ID, rec.WorkspaceID, rec.ContextSpaceID, rec.GraphID, rec.GraphVersion, rec.SpaceVersion,
		rec.ActorID, string(rec.ActorType), rec.AgentID, string(rec.DeliveryMode), rec.PackID, rec.SnapshotVersion,
		rec.IdempotencyKey, rec.RequestFingerprintVersion, rec.RequestFingerprint,
		string(rec.Status), rec.ErrorCode, rec.TaskHash, rec.TaskHashAlgo, rec.DiscoveryMethod,
		rec.ProfileUsed, rec.ProfileSource, rec.RecommendedScope, rec.CompletenessState,
		rec.BudgetRequested, rec.BudgetEstimated, rec.BudgetExceeded, rec.BudgetTrimmed,
		rec.EstimatorVersion, rec.Filtered, rec.RemovedBudgetCount,
		rec.DeliveredNodeCount, rec.DeliveredRelCount, rec.DigestVersion,
		rec.DeliveryDigest, string(traceBytes), rec.RecordedAt, rec.CompletedAt, rec.DurationMs,
	).Scan(&insertedID)

	if scanErr == nil {
		return RecordResult{ReceiptID: insertedID, Reused: false, Persisted: true}, nil
	}

	if !errors.Is(scanErr, sql.ErrNoRows) {
		log.Printf("receipt_persist_failed correlation_id=%s status=%s mode=%s err=%s",
			sanitizeLogVal(correlationID), rec.Status, rec.DeliveryMode, sanitizeLogVal(scanErr.Error()))
		return RecordResult{Persisted: false}, nil
	}

	// ON CONFLICT DO NOTHING fired: fetch existing row and verify fingerprint + digest.
	if rec.IdempotencyKey == nil {
		return RecordResult{Persisted: false}, nil
	}
	var existingID uuid.UUID
	var existingFP, existingDigest string
	fetchErr := sqlDB.QueryRowContext(ctxWrite, `
		SELECT id, request_fingerprint, delivery_digest
		  FROM context_delivery_receipts
		 WHERE workspace_id = $1 AND actor_id = $2 AND idempotency_key = $3
	`, rec.WorkspaceID, rec.ActorID, *rec.IdempotencyKey).Scan(&existingID, &existingFP, &existingDigest)
	if fetchErr != nil {
		log.Printf("receipt_idempotency_lookup_failed correlation_id=%s err=%s",
			sanitizeLogVal(correlationID), sanitizeLogVal(fetchErr.Error()))
		return RecordResult{Persisted: false}, nil
	}
	if existingFP != rec.RequestFingerprint {
		return RecordResult{ReceiptID: existingID, Reused: true, Persisted: true}, ErrIdempotencyConflict
	}
	if existingDigest != rec.DeliveryDigest {
		return RecordResult{ReceiptID: existingID, Reused: true, Persisted: true}, ErrIdempotencyResultChanged
	}
	return RecordResult{ReceiptID: existingID, Reused: true, Persisted: true}, nil
}

func sanitizeLogVal(s string) string {
	if len(s) > 120 {
		s = s[:120]
	}
	return strings.ReplaceAll(strings.ReplaceAll(s, "\n", " "), "\r", " ")
}
