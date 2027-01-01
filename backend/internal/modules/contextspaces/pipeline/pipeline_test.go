package pipeline_test

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/discovery"
	"referenzo/backend/internal/modules/contextspaces/pipeline"
	"referenzo/backend/internal/modules/contextspaces/receipts"
	"referenzo/backend/internal/platform/database"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestPipeline_EndToEndSecurityDigestBudgetAndCancellation(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Fatal("TEST_DATABASE_URL must be set for PostgreSQL tests (never falls back to DATABASE_URL)")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatalf("connect test db: %v", err)
	}

	now := time.Now().UTC()
	userID := shared.NewID()
	wsA := shared.NewID()
	wsB := shared.NewID()
	agentID := shared.NewID()

	if err := db.Exec(`
		INSERT INTO users (id, status, credentials_version, created_at, updated_at)
		VALUES (?, 'active', 1, ?, ?)
	`, userID, now, now).Error; err != nil {
		t.Fatalf("seed user: %v", err)
	}
	for _, ws := range []struct {
		id   uuid.UUID
		name string
	}{{wsA, "Pipe-A"}, {wsB, "Pipe-B"}} {
		if err := db.Exec(`
			INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at)
			VALUES (?, ?, ?, '', ?, ?, ?)
		`, ws.id, ws.name, strings.ToLower(ws.name)+"-"+ws.id.String()[24:], userID, now, now).Error; err != nil {
			t.Fatalf("seed workspace: %v", err)
		}
	}

	seedSpaceWithChild := func(wsID uuid.UUID, spName, dirName, masterName, childName string) (uuid.UUID, uuid.UUID, uuid.UUID, uuid.UUID, uuid.UUID) {
		spID := shared.NewID()
		gID := shared.NewID()
		dID := shared.NewID()
		mID := shared.NewID()
		cID := shared.NewID()
		if err := db.Exec(`
			INSERT INTO context_spaces (id, workspace_id, name, slug, description, status, space_version, created_by, created_by_type, created_at, updated_at)
			VALUES (?, ?, ?, ?, '', 'active', 1, ?, 'admin', ?, ?)
		`, spID, wsID, spName, "sp-"+spID.String()[24:], userID, now, now).Error; err != nil {
			t.Fatalf("seed space: %v", err)
		}
		if err := db.Exec(`
			INSERT INTO context_graphs (id, context_space_id, workspace_id, graph_version, created_at, updated_at)
			VALUES (?, ?, ?, 1, ?, ?)
		`, gID, spID, wsID, now, now).Error; err != nil {
			t.Fatalf("seed graph: %v", err)
		}
		if err := db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Exec(`
				INSERT INTO context_directives (id, context_space_id, graph_id, master_node_id, master_node_is_master, name, slug, description, status, directive_version, created_by, created_by_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, true, ?, ?, '', 'active', 1, ?, 'admin', ?, ?)
			`, dID, spID, gID, mID, dirName, "d-"+dID.String()[24:], userID, now, now).Error; err != nil {
				return err
			}
			if err := tx.Exec(`
				INSERT INTO context_nodes (id, context_space_id, graph_id, directive_id, name, slug, path, node_type, summary, description, content_doc, content_schema_version, content_hash, is_master_node, inheritance_policy, verification_state, status, node_version, position_x, position_y, created_by, created_by_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, 'rule', ?, '', '{"components":[{"id":"00000000-0000-0000-0000-000000000001","type":"rule","polarity":"must","policy":"required","statement":"Always rotate refresh tokens safely"}]}'::jsonb, 1, 'h-m', true, 'always_inherit', 'verified', 'active', 1, 0, 0, ?, 'admin', ?, ?)
			`, mID, spID, gID, dID, masterName, "m-"+mID.String()[24:], "/"+mID.String(), masterName, userID, now, now).Error; err != nil {
				return err
			}
			if err := tx.Exec(`
				INSERT INTO context_node_revisions (id, context_space_id, graph_id, node_id, node_version, graph_version, name, node_type, summary, content_doc, content_schema_version, content_hash, inheritance_policy, change_category, change_summary, changed_by, changed_by_type, created_at)
				VALUES (?, ?, ?, ?, 1, 1, ?, 'rule', ?, '{"components":[{"id":"00000000-0000-0000-0000-000000000001","type":"rule","polarity":"must","policy":"required","statement":"Always rotate refresh tokens safely"}]}'::jsonb, 1, 'h-m', 'always_inherit', 'lifecycle', 'Baseline test fixture revision', ?, 'admin', ?)
			`, shared.NewID(), spID, gID, mID, masterName, masterName, userID, now).Error; err != nil {
				return err
			}
			if err := tx.Exec(`
				INSERT INTO context_nodes (id, context_space_id, graph_id, directive_id, parent_id, name, slug, path, node_type, summary, description, content_doc, content_schema_version, content_hash, is_master_node, inheritance_policy, verification_state, status, node_version, position_x, position_y, created_by, created_by_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'documentation', ?, '', '{"components":[]}'::jsonb, 1, 'h-c', false, 'contextual', 'verified', 'active', 1, 100, 100, ?, 'admin', ?, ?)
			`, cID, spID, gID, dID, mID, childName, "c-"+cID.String()[24:], "/"+mID.String()+"/"+cID.String(), childName, userID, now, now).Error; err != nil {
				return err
			}
			return tx.Exec(`
				INSERT INTO context_node_revisions (id, context_space_id, graph_id, node_id, node_version, graph_version, name, node_type, summary, content_doc, content_schema_version, content_hash, inheritance_policy, change_category, change_summary, changed_by, changed_by_type, created_at)
				VALUES (?, ?, ?, ?, 1, 1, ?, 'documentation', ?, '{"components":[]}'::jsonb, 1, 'h-c', 'contextual', 'lifecycle', 'Baseline test fixture revision', ?, 'admin', ?)
			`, shared.NewID(), spID, gID, cID, childName, childName, userID, now).Error
		}); err != nil {
			t.Fatalf("seed directive/nodes: %v", err)
		}
		return spID, gID, dID, mID, cID
	}

	spAllowed, _, _, mAllowed, _ := seedSpaceWithChild(wsA, "Authentication", "Authentication", "Refresh Token Rotation", "Token Endpoint Guide")
	spDenied, _, _, _, _ := seedSpaceWithChild(wsA, "Refresh Token", "Refresh Token", "Secret Rotation Policy", "Secret Endpoint")
	_, _, _, _, _ = seedSpaceWithChild(wsB, "Authentication", "Authentication", "Foreign Token", "Foreign Guide")

	// Deny agent access to spDenied.
	if err := db.Exec(`
		INSERT INTO context_access_grants (
			id, workspace_id, context_space_id, space_id,
			principal_type, principal_id, capability, effect, created_by, created_at, updated_at
		) VALUES (?, ?, ?, ?, 'agent', ?, ?, 'deny', ?, ?, ?)
	`, shared.NewID(), wsA, spDenied, spDenied, agentID, string(pipeline.CapPipelineRead), userID, now, now).Error; err != nil {
		t.Fatalf("insert deny grant: %v", err)
	}

	authz := secauthz.NewService()
	svc := &pipeline.Service{
		DB:    db,
		Authz: authz,
		ContextPacks: &contextpacks.Service{
			DB:         db,
			Repository: &contextpacks.Repository{DB: db},
			Authz:      authz,
		},
		Discoverer: discovery.NewDeterministicDiscoverer(),
	}

	agent := secid.Actor{
		ID:           agentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  wsA,
		CredentialOK: true,
		Capabilities: map[string]bool{string(pipeline.CapPipelineRead): true},
	}

	// 1. Full end-to-end task assembly without any Pack ID.
	resDev, err := svc.AssembleTaskContext(context.Background(), wsA, agent, pipeline.PipelineRequest{
		Task:    "Implement refresh token rotation",
		Profile: "development",
	})
	if err != nil {
		t.Fatalf("AssembleTaskContext (development) failed: %v", err)
	}
	if resDev.Mode != "pipeline" || resDev.ContextSpaceID != spAllowed.String() {
		t.Fatalf("expected pipeline mode on spAllowed, got mode=%s space=%s", resDev.Mode, resDev.ContextSpaceID)
	}
	if resDev.ProfileUsed != discovery.ProfileDevelopment || resDev.ProfileSource != discovery.ProfileSourceExplicit {
		t.Fatalf("unexpected profile metadata: %s / %s", resDev.ProfileUsed, resDev.ProfileSource)
	}
	rawJSON, _ := json.Marshal(resDev)
	if strings.Contains(string(rawJSON), spDenied.String()) {
		t.Fatalf("security leak: denied space %s appeared in pipeline response", spDenied)
	}

	// 2. Profile change differentiates delivery_digest.
	resRev, err := svc.AssembleTaskContext(context.Background(), wsA, agent, pipeline.PipelineRequest{
		Task:    "Implement refresh token rotation",
		Profile: "review",
	})
	if err != nil {
		t.Fatalf("AssembleTaskContext (review) failed: %v", err)
	}
	if resRev.DeliveryDigest == resDev.DeliveryDigest {
		t.Fatal("expected delivery_digest to change when profile changes")
	}

	// 3. Budget overflow preserves mandatory content with budget.exceeded=true and distinct digest.
	resOver, err := svc.AssembleTaskContext(context.Background(), wsA, agent, pipeline.PipelineRequest{
		Task:        "Implement refresh token rotation",
		Profile:     "development",
		TokenBudget: 5,
	})
	if err != nil {
		t.Fatalf("AssembleTaskContext (overflow) failed: %v", err)
	}
	if !resOver.Budget.Exceeded {
		t.Fatalf("expected budget.exceeded=true, got %+v", resOver.Budget)
	}
	foundMaster := false
	for _, it := range resOver.Items {
		if it.NodeID == mAllowed.String() {
			foundMaster = true
		}
	}
	if !foundMaster {
		t.Fatalf("expected mandatory master node %s preserved on overflow, got %+v", mAllowed, resOver.Items)
	}
	if resOver.DeliveryDigest == resDev.DeliveryDigest {
		t.Fatal("expected delivery_digest to change when budget changes")
	}

	// 4. Cross-Workspace access rejected.
	if _, err := svc.AssembleTaskContext(context.Background(), wsB, agent, pipeline.PipelineRequest{
		Task: "Authentication",
	}); err == nil {
		t.Fatal("expected cross-Workspace request to be rejected")
	}

	// 5. Revoked agent credential rejected before delivery.
	revoked := agent
	revoked.CredentialOK = false
	if _, err := svc.AssembleTaskContext(context.Background(), wsA, revoked, pipeline.PipelineRequest{
		Task: "Authentication",
	}); err == nil {
		t.Fatal("expected revoked agent credential to be rejected")
	}

	// 6. Unknown explicit profile returns VALIDATION_ERROR.
	_, err = svc.AssembleTaskContext(context.Background(), wsA, agent, pipeline.PipelineRequest{
		Task:    "Authentication",
		Profile: "unknown_xyz",
	})
	var appErr *shared.AppError
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeValidationError {
		t.Fatalf("expected VALIDATION_ERROR for unknown profile, got %v", err)
	}

	// 7. No confident match returns structured NOT_FOUND containing NO_CONFIDENT_CONTEXT_MATCH.
	_, err = svc.AssembleTaskContext(context.Background(), wsA, agent, pipeline.PipelineRequest{
		Task: "completely unrelated zeppelin banana",
	})
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeNotFound || !strings.Contains(appErr.Message, "NO_CONFIDENT_CONTEXT_MATCH") {
		t.Fatalf("expected NOT_FOUND/NO_CONFIDENT_CONTEXT_MATCH, got %v", err)
	}

	// 8. Cancellation aborts immediately.
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := svc.AssembleTaskContext(ctx, wsA, agent, pipeline.PipelineRequest{
		Task: "Authentication",
	}); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}
}

type failingDiscoverer struct{ err error }

func (f failingDiscoverer) Discover(_ context.Context, _ discovery.DiscoveryInput) (discovery.DiscoveryResult, error) {
	return discovery.DiscoveryResult{}, f.err
}

func TestPipeline_DeliveryReceiptsIntegration(t *testing.T) {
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
	otherWS := shared.NewID()
	agentID := shared.NewID()
	spID := shared.NewID()
	gID := shared.NewID()
	dID := shared.NewID()
	mID := shared.NewID()

	if err := db.Exec(`INSERT INTO users (id, status, credentials_version, created_at, updated_at) VALUES (?, 'active', 1, ?, ?)`, userID, now, now).Error; err != nil {
		t.Fatalf("seed user: %v", err)
	}
	for _, ws := range []uuid.UUID{wsID, otherWS} {
		if err := db.Exec(`INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at) VALUES (?, 'PipeRec WS', ?, '', ?, ?, ?)`, ws, "pr-ws-"+ws.String()[24:], userID, now, now).Error; err != nil {
			t.Fatalf("seed workspace: %v", err)
		}
	}
	if err := db.Exec(`INSERT INTO context_spaces (id, workspace_id, name, slug, description, status, space_version, created_by, created_by_type, created_at, updated_at) VALUES (?, ?, 'Payments', ?, '', 'active', 1, ?, 'admin', ?, ?)`, spID, wsID, "sp-"+spID.String()[24:], userID, now, now).Error; err != nil {
		t.Fatalf("seed space: %v", err)
	}
	if err := db.Exec(`INSERT INTO context_graphs (id, context_space_id, workspace_id, graph_version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`, gID, spID, wsID, now, now).Error; err != nil {
		t.Fatalf("seed graph: %v", err)
	}
	if err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec(`INSERT INTO context_directives (id, context_space_id, graph_id, master_node_id, master_node_is_master, name, slug, description, status, directive_version, created_by, created_by_type, created_at, updated_at) VALUES (?, ?, ?, ?, true, 'Payments', ?, '', 'active', 1, ?, 'admin', ?, ?)`, dID, spID, gID, mID, "d-"+dID.String()[24:], userID, now, now).Error; err != nil {
			return err
		}
		if err := tx.Exec(`INSERT INTO context_nodes (id, context_space_id, graph_id, directive_id, name, slug, path, node_type, summary, description, content_doc, content_schema_version, content_hash, is_master_node, inheritance_policy, verification_state, status, node_version, position_x, position_y, created_by, created_by_type, created_at, updated_at) VALUES (?, ?, ?, ?, 'Webhook Signature Verification', ?, ?, 'rule', 'Verify HMAC signatures', '', '{"components":[{"id":"00000000-0000-0000-0000-000000000001","type":"rule","polarity":"must","policy":"required","statement":"Verify webhook HMAC"}]}'::jsonb, 1, 'h-m', true, 'always_inherit', 'verified', 'active', 1, 0, 0, ?, 'admin', ?, ?)`, mID, spID, gID, dID, "m-"+mID.String()[24:], "/"+mID.String(), userID, now, now).Error; err != nil {
			return err
		}
		return tx.Exec(`INSERT INTO context_node_revisions (id, context_space_id, graph_id, node_id, node_version, graph_version, name, node_type, summary, content_doc, content_schema_version, content_hash, inheritance_policy, change_category, change_summary, changed_by, changed_by_type, created_at) VALUES (?, ?, ?, ?, 1, 1, 'Webhook Signature Verification', 'rule', 'Verify HMAC signatures', '{"components":[{"id":"00000000-0000-0000-0000-000000000001","type":"rule","polarity":"must","policy":"required","statement":"Verify webhook HMAC"}]}'::jsonb, 1, 'h-m', 'always_inherit', 'lifecycle', 'Baseline test fixture revision', ?, 'admin', ?)`, shared.NewID(), spID, gID, mID, userID, now).Error
	}); err != nil {
		t.Fatalf("seed directive/node: %v", err)
	}

	authz := secauthz.NewService()
	writer := &receipts.Writer{DB: db}
	svc := &pipeline.Service{
		DB:           db,
		Authz:        authz,
		ContextPacks: &contextpacks.Service{DB: db, Repository: &contextpacks.Repository{DB: db}, Authz: authz},
		Receipts:     writer,
		Discoverer:   discovery.NewDeterministicDiscoverer(),
	}
	agent := secid.Actor{
		ID:           agentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  wsID,
		CredentialOK: true,
		Capabilities: map[string]bool{string(pipeline.CapPipelineRead): true},
	}

	// 1. Completed receipt persisted without exposing receipt internals in MCP DTO or storing raw task text.
	task := "Verify webhook signature confidential-marker-999"
	idemKey := "pipe-idem-" + shared.NewID().String()
	out, err := svc.AssembleTaskContext(context.Background(), wsID, agent, pipeline.PipelineRequest{
		Task:           task,
		Profile:        "security",
		IdempotencyKey: &idemKey,
		CorrelationID:  "corr-pipe-ok",
	})
	// "security" is not a valid profile; verify no receipt written on validation error.
	if err == nil {
		t.Fatal("expected invalid profile error")
	}
	var count int64
	db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ?`, wsID).Scan(&count)
	if count != 0 {
		t.Fatalf("expected 0 receipts on validation failure, got %d", count)
	}

	out, err = svc.AssembleTaskContext(context.Background(), wsID, agent, pipeline.PipelineRequest{
		Task:           task,
		Profile:        "review",
		IdempotencyKey: &idemKey,
		CorrelationID:  "corr-pipe-ok",
	})
	if err != nil {
		t.Fatalf("AssembleTaskContext failed: %v", err)
	}
	dtoJSON, _ := json.Marshal(out)
	if strings.Contains(string(dtoJSON), "receipt_id") || strings.Contains(string(dtoJSON), "receipt") {
		t.Fatalf("P1-E MCP response must not expose receipt internals: %s", string(dtoJSON))
	}

	var status, digest, taskHash, traceJSON string
	var deliveredNodes int
	var completedAt *time.Time
	var recSpaceID *uuid.UUID
	if err := db.Raw(`
		SELECT status, delivery_digest, task_hash, discovery_trace_json::text, delivered_node_count, completed_at, context_space_id
		  FROM context_delivery_receipts
		 WHERE workspace_id = ? AND actor_id = ? AND idempotency_key = ?
	`, wsID, agentID, idemKey).Row().Scan(&status, &digest, &taskHash, &traceJSON, &deliveredNodes, &completedAt, &recSpaceID); err != nil {
		t.Fatalf("query completed receipt: %v", err)
	}
	if status != "completed" || digest != out.DeliveryDigest || deliveredNodes != len(out.Items) || completedAt == nil || recSpaceID == nil || *recSpaceID != spID {
		t.Fatalf("unexpected completed receipt: status=%s digest=%s/%s nodes=%d completed=%v space=%v", status, digest, out.DeliveryDigest, deliveredNodes, completedAt, recSpaceID)
	}
	if strings.Contains(taskHash, "confidential-marker-999") || strings.Contains(traceJSON, "confidential-marker-999") {
		t.Fatal("raw task text leaked into delivery receipt")
	}

	// 2. Idempotency replay succeeds with same row; different profile returns 409 CONFLICT.
	if _, err := svc.AssembleTaskContext(context.Background(), wsID, agent, pipeline.PipelineRequest{
		Task:           task,
		Profile:        "review",
		IdempotencyKey: &idemKey,
	}); err != nil {
		t.Fatalf("idempotent replay failed: %v", err)
	}
	_, err = svc.AssembleTaskContext(context.Background(), wsID, agent, pipeline.PipelineRequest{
		Task:           task,
		Profile:        "debugging",
		IdempotencyKey: &idemKey,
	})
	var appErr *shared.AppError
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeConflict || !strings.Contains(appErr.Message, "IDEMPOTENCY_CONFLICT") {
		t.Fatalf("expected 409 IDEMPOTENCY_CONFLICT, got %v", err)
	}

	// 3. No match receipt persisted.
	_, err = svc.AssembleTaskContext(context.Background(), wsID, agent, pipeline.PipelineRequest{
		Task: "completely unrelated zeppelin banana",
	})
	if err == nil {
		t.Fatal("expected no_match error")
	}
	var noMatchCount int64
	db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ? AND status = 'no_match' AND error_code = 'NO_CONFIDENT_CONTEXT_MATCH' AND completed_at IS NOT NULL AND context_space_id IS NULL`, wsID).Scan(&noMatchCount)
	if noMatchCount != 1 {
		t.Fatalf("expected 1 no_match receipt with completed_at and nil space_id, got %d", noMatchCount)
	}

	// 4. Cancelled receipt persisted even when caller context is already cancelled.
	cCtx, cCancel := context.WithCancel(context.Background())
	cCancel()
	if _, err := svc.AssembleTaskContext(cCtx, wsID, agent, pipeline.PipelineRequest{
		Task: "webhook signature",
	}); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}
	var cancelCount int64
	db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ? AND status = 'cancelled' AND error_code = 'CONTEXT_CANCELLED' AND completed_at IS NULL`, wsID).Scan(&cancelCount)
	if cancelCount != 1 {
		t.Fatalf("expected 1 cancelled receipt with completed_at IS NULL, got %d", cancelCount)
	}

	// 5. Failed receipt persisted on unexpected runtime error.
	svcFail := *svc
	svcFail.Discoverer = failingDiscoverer{err: errors.New("boom")}
	if _, err := svcFail.AssembleTaskContext(context.Background(), wsID, agent, pipeline.PipelineRequest{
		Task: "webhook signature",
	}); err == nil {
		t.Fatal("expected runtime error")
	}
	var failCount int64
	db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ? AND status = 'failed' AND completed_at IS NULL`, wsID).Scan(&failCount)
	if failCount != 1 {
		t.Fatalf("expected 1 failed receipt with completed_at IS NULL, got %d", failCount)
	}

	// 6. Pre-auth failure (revoked credentials, cross-Workspace) writes zero additional receipts.
	var before int64
	db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ?`, wsID).Scan(&before)
	revoked := agent
	revoked.CredentialOK = false
	_, _ = svc.AssembleTaskContext(context.Background(), wsID, revoked, pipeline.PipelineRequest{Task: "webhook"})
	_, _ = svc.AssembleTaskContext(context.Background(), otherWS, agent, pipeline.PipelineRequest{Task: "webhook"})
	var after int64
	db.Raw(`SELECT count(*) FROM context_delivery_receipts WHERE workspace_id = ?`, wsID).Scan(&after)
	if after != before {
		t.Fatalf("expected no receipts on pre-auth failures, before=%d after=%d", before, after)
	}

	// 7. Best-effort persistence outage never breaks delivery.
	svcNoDB := *svc
	svcNoDB.Receipts = &receipts.Writer{DB: nil}
	outNoDB, err := svcNoDB.AssembleTaskContext(context.Background(), wsID, agent, pipeline.PipelineRequest{
		Task:    task,
		Profile: "review",
	})
	if err != nil || outNoDB == nil || outNoDB.DeliveryDigest != out.DeliveryDigest {
		t.Fatalf("expected delivery to succeed during receipt DB outage, got err=%v", err)
	}
}
