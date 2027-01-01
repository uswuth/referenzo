package contextpacks_test

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/receipts"
	"referenzo/backend/internal/platform/database"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestDeliveryReceipts_SnapshotLiveAuthzIdempotencyAndFK(t *testing.T) {
	f := setupFixture(t)
	if err := database.ApplyDeliveryReceiptsSchema(f.db); err != nil {
		t.Fatalf("apply delivery receipts schema: %v", err)
	}
	ctx := context.Background()
	writer := &receipts.Writer{DB: f.db}
	svc := &contextpacks.Service{
		DB:         f.db,
		Repository: f.repo,
		Authz:      secauthz.NewService(),
		Receipts:   writer,
	}

	admin := secid.Actor{
		ID:           f.userID,
		Type:         secid.ActorAdmin,
		WorkspaceID:  f.wsA,
		CredentialOK: true,
	}
	agentID := shared.NewID()
	agent := secid.Actor{
		ID:           agentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  f.wsA,
		CredentialOK: true,
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true},
	}

	snapPack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_rec_snap_" + shared.NewID().String()[24:],
		Name:    "Receipt Snapshot Pack",
		Mode:    contextpacks.ModeSnapshot,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("create snapshot pack: %v", err)
	}
	snapPackID := uuid.MustParse(snapPack.ID)

	livePack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_rec_live_" + shared.NewID().String()[24:],
		Name:    "Receipt Live Pack",
		Mode:    contextpacks.ModeLive,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("create live pack: %v", err)
	}
	livePackID := uuid.MustParse(livePack.ID)

	// 1. Snapshot mode delivery writes pack_snapshot receipt with pack_id + snapshot_version.
	snapKey := "cp-snap-" + shared.NewID().String()
	snapOut, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{
		PackID:         &snapPackID,
		IdempotencyKey: &snapKey,
		CorrelationID:  "corr-cp-snap",
	})
	if err != nil {
		t.Fatalf("snapshot delivery: %v", err)
	}
	rawSnap, _ := json.Marshal(snapOut)
	if strings.Contains(string(rawSnap), "receipt_id") {
		t.Fatalf("AgentPackDeliveryDTO must not expose receipt_id: %s", string(rawSnap))
	}
	var mode, status, digest string
	var gotPackID *uuid.UUID
	var gotSnapVer *int64
	var gotNodes, gotRels int
	var completedAt *time.Time
	if err := f.db.Raw(`
		SELECT delivery_mode, status, delivery_digest, pack_id, snapshot_version,
		       delivered_node_count, delivered_rel_count, completed_at
		  FROM context_delivery_receipts
		 WHERE workspace_id = ? AND actor_id = ? AND idempotency_key = ?
	`, f.wsA, agentID, snapKey).Row().Scan(&mode, &status, &digest, &gotPackID, &gotSnapVer, &gotNodes, &gotRels, &completedAt); err != nil {
		t.Fatalf("query snapshot receipt: %v", err)
	}
	if mode != "pack_snapshot" || status != "completed" || digest != snapOut.DeliveryDigest ||
		gotPackID == nil || *gotPackID != snapPackID || gotSnapVer == nil || *gotSnapVer != snapOut.SnapshotVersion ||
		gotNodes != len(snapOut.Items) || gotRels != len(snapOut.Relationships) || completedAt == nil {
		t.Fatalf("unexpected snapshot receipt: mode=%s status=%s pack=%v snapVer=%v nodes=%d rels=%d completed=%v",
			mode, status, gotPackID, gotSnapVer, gotNodes, gotRels, completedAt)
	}

	// 2. Live mode delivery writes pack_live receipt with pack_id and NULL snapshot_version.
	liveKey := "cp-live-" + shared.NewID().String()
	liveOut, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{
		PackID:         &livePackID,
		IdempotencyKey: &liveKey,
		CorrelationID:  "corr-cp-live",
	})
	if err != nil {
		t.Fatalf("live delivery: %v", err)
	}
	if err := f.db.Raw(`
		SELECT delivery_mode, status, delivery_digest, pack_id, snapshot_version,
		       delivered_node_count, delivered_rel_count, completed_at
		  FROM context_delivery_receipts
		 WHERE workspace_id = ? AND actor_id = ? AND idempotency_key = ?
	`, f.wsA, agentID, liveKey).Row().Scan(&mode, &status, &digest, &gotPackID, &gotSnapVer, &gotNodes, &gotRels, &completedAt); err != nil {
		t.Fatalf("query live receipt: %v", err)
	}
	if mode != "pack_live" || status != "completed" || digest != liveOut.DeliveryDigest ||
		gotPackID == nil || *gotPackID != livePackID || gotSnapVer != nil || completedAt == nil {
		t.Fatalf("unexpected live receipt: mode=%s status=%s pack=%v snapVer=%v completed=%v",
			mode, status, gotPackID, gotSnapVer, completedAt)
	}

	// 3. Idempotent replay succeeds with single row.
	if _, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{
		PackID:         &snapPackID,
		IdempotencyKey: &snapKey,
	}); err != nil {
		t.Fatalf("idempotent replay failed: %v", err)
	}
	var count int64
	f.db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ? AND actor_id = ? AND idempotency_key = ?`, f.wsA, agentID, snapKey).Scan(&count)
	if count != 1 {
		t.Fatalf("expected 1 receipt after replay, got %d", count)
	}

	// 4. Same key with different pack_id -> 409 IDEMPOTENCY_CONFLICT.
	_, err = svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{
		PackID:         &livePackID,
		IdempotencyKey: &snapKey,
	})
	var appErr *shared.AppError
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeConflict || !strings.Contains(appErr.Message, "IDEMPOTENCY_CONFLICT") {
		t.Fatalf("expected 409 IDEMPOTENCY_CONFLICT, got %v", err)
	}

	// 5. Same key + same pack_id after denying nodeA1b (digest changes) -> 409 IDEMPOTENCY_RESULT_CHANGED.
	if err := f.db.Exec(`
		INSERT INTO context_access_grants (
			id, workspace_id, context_space_id, node_id,
			principal_type, principal_id, capability, effect, created_by, created_at, updated_at
		) VALUES (?, ?, ?, ?, 'agent', ?, ?, 'deny', ?, NOW(), NOW())
	`, shared.NewID(), f.wsA, f.spaceA1, f.nodeA1b, agentID, string(contextpacks.CapPackRead), f.userID).Error; err != nil {
		t.Fatalf("deny nodeA1b: %v", err)
	}
	_, err = svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{
		PackID:         &snapPackID,
		IdempotencyKey: &snapKey,
	})
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeConflict || !strings.Contains(appErr.Message, "IDEMPOTENCY_RESULT_CHANGED") {
		t.Fatalf("expected 409 IDEMPOTENCY_RESULT_CHANGED, got %v", err)
	}

	// 6. Pre-auth failures (revoked creds, cross-Workspace, missing cap) write 0 additional receipts.
	var before int64
	f.db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ?`, f.wsA).Scan(&before)
	revoked := agent
	revoked.CredentialOK = false
	_, _ = svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, revoked, contextpacks.GetDeliveryRequest{PackID: &snapPackID})
	_, _ = svc.GetPackDelivery(ctx, f.wsB, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &snapPackID})
	noCap := agent
	noCap.Capabilities = map[string]bool{}
	_, _ = svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, noCap, contextpacks.GetDeliveryRequest{PackID: &snapPackID})
	var after int64
	f.db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ?`, f.wsA).Scan(&after)
	if after != before {
		t.Fatalf("expected 0 receipts on pre-auth failures, before=%d after=%d", before, after)
	}

	// 7. Cancelled request persists status=cancelled with completed_at IS NULL.
	cCtx, cCancel := context.WithCancel(context.Background())
	cCancel()
	if _, err := svc.GetPackDelivery(cCtx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &snapPackID}); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}
	var cancelCount int64
	f.db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ? AND actor_id = ? AND status = 'cancelled' AND error_code = 'CONTEXT_CANCELLED' AND completed_at IS NULL`, f.wsA, agentID).Scan(&cancelCount)
	if cancelCount != 1 {
		t.Fatalf("expected 1 cancelled receipt, got %d", cancelCount)
	}

	// 8. Non-fatal receipt DB outage never breaks pack delivery.
	svcNoDB := *svc
	svcNoDB.Receipts = &receipts.Writer{DB: nil}
	outNoDB, err := svcNoDB.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &livePackID})
	if err != nil || outNoDB == nil || outNoDB.Mode != contextpacks.ModeLive {
		t.Fatalf("expected live delivery to succeed during receipt DB outage, got err=%v", err)
	}

	// 9. Deletion / composite FK behavior:
	//    a) Snapshot pack deletion stays blocked by fk_pack_ver_pack_scope (WP1 retention).
	if err := f.db.Exec(`DELETE FROM context_packs WHERE id = ?`, snapPackID).Error; err == nil {
		t.Fatal("expected snapshot pack deletion to be restricted by fk_pack_ver_pack_scope")
	}
	//    b) Deleting a live pack (no snapshot version rows) triggers ON DELETE SET NULL (pack_id)
	//       on context_delivery_receipts while preserving the append-only audit receipt row.
	if err := f.db.Exec(`DELETE FROM context_packs WHERE id = ?`, livePackID).Error; err != nil {
		t.Fatalf("delete live pack to verify ON DELETE SET NULL FK: %v", err)
	}
	var nullPackID *uuid.UUID
	var nullSnapVer *int64
	var preservedStatus string
	if err := f.db.Raw(`
		SELECT pack_id, snapshot_version, status
		  FROM context_delivery_receipts
		 WHERE workspace_id = ? AND actor_id = ? AND idempotency_key = ?
	`, f.wsA, agentID, liveKey).Row().Scan(&nullPackID, &nullSnapVer, &preservedStatus); err != nil {
		t.Fatalf("live receipt row must survive pack deletion: %v", err)
	}
	if nullPackID != nil || nullSnapVer != nil || preservedStatus != "completed" {
		t.Fatalf("expected pack_id=NULL, snapshot_version=NULL, status=completed after live pack delete, got pack=%v snapVer=%v status=%s",
			nullPackID, nullSnapVer, preservedStatus)
	}
}
