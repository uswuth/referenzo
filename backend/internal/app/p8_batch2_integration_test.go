//go:build postgres

package app

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/provenance"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/contextspaces/verification"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestP8Batch2VerificationQueueAndObservatoryFilter(t *testing.T) {
	application := newPostgresTestApp(t)
	defer CleanupTestData(t, application.DB)

	ctx := context.Background()

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[spaces.ServiceInterface](shared.BeanContextSpaceService)
	dirSvc, _ := shared.Resolve[*directives.Service](shared.BeanContextDirectiveService)
	nodeSvc, _ := shared.Resolve[nodes.ServiceInterface](shared.BeanContextNodeService)
	verSvc, _ := shared.Resolve[*verification.Service](shared.BeanContextVerificationService)
	provSvc, _ := shared.Resolve[*provenance.Service](shared.BeanContextProvenanceService)
	accessSvc, _ := shared.Resolve[*access.Service](shared.BeanContextAccessService)

	suffix := uuid.NewString()[:8]
	adminID, adminCookies := registerAndLoginTestUser(t, application, "p8b2-admin-"+suffix+"@example.com", "StrongPass!123")
	collabID, collabCookies := registerAndLoginTestUser(t, application, "p8b2-collab-"+suffix+"@example.com", "StrongPass!123")
	viewerID, viewerCookies := registerAndLoginTestUser(t, application, "p8b2-viewer-"+suffix+"@example.com", "StrongPass!123")
	otherID, _ := registerAndLoginTestUser(t, application, "p8b2-other-"+suffix+"@example.com", "StrongPass!123")

	wsA, err := wsSvc.Create(ctx, adminID, workspaces.CreateWorkspaceRequest{Name: "P8B2 WS A " + suffix})
	if err != nil {
		t.Fatalf("create wsA: %v", err)
	}
	wsB, err := wsSvc.Create(ctx, otherID, workspaces.CreateWorkspaceRequest{Name: "P8B2 WS B " + suffix})
	if err != nil {
		t.Fatalf("create wsB: %v", err)
	}
	wsAID, _ := uuid.Parse(wsA.ID)
	wsBID, _ := uuid.Parse(wsB.ID)

	now := time.Now().UTC()
	if err := application.DB.Create(&workspaces.WorkspaceMember{
		ID:          shared.NewID(),
		WorkspaceID: wsAID,
		UserID:      collabID,
		Role:        workspaces.RoleMember,
		Status:      "active",
		JoinedAt:    now,
	}).Error; err != nil {
		t.Fatalf("add collab member: %v", err)
	}
	if err := application.DB.Create(&workspaces.WorkspaceMember{
		ID:          shared.NewID(),
		WorkspaceID: wsAID,
		UserID:      viewerID,
		Role:        workspaces.RoleViewer,
		Status:      "active",
		JoinedAt:    now,
	}).Error; err != nil {
		t.Fatalf("add viewer member: %v", err)
	}

	adminActor := secid.Actor{ID: adminID, Type: secid.ActorAdmin, WorkspaceID: wsAID, CredentialOK: true}
	otherActor := secid.Actor{ID: otherID, Type: secid.ActorAdmin, WorkspaceID: wsBID, CredentialOK: true}

	spaceA, err := spaceSvc.Create(ctx, wsAID, adminActor, spaces.CreateRequest{Name: "Space A " + suffix})
	if err != nil {
		t.Fatalf("create spaceA: %v", err)
	}
	spaceAArch, err := spaceSvc.Create(ctx, wsAID, adminActor, spaces.CreateRequest{Name: "Space A Archived " + suffix})
	if err != nil {
		t.Fatalf("create spaceAArch: %v", err)
	}
	spaceB, err := spaceSvc.Create(ctx, wsBID, otherActor, spaces.CreateRequest{Name: "Space B " + suffix})
	if err != nil {
		t.Fatalf("create spaceB: %v", err)
	}

	spaceAID := uuid.MustParse(spaceA.ID)
	graphAID := uuid.MustParse(spaceA.Graph.ID)
	spaceAArchID := uuid.MustParse(spaceAArch.ID)
	spaceBID := uuid.MustParse(spaceB.ID)

	dir1, err := dirSvc.Create(ctx, wsAID, spaceAID, adminActor, directives.CreateRequest{Name: "Dir One"})
	if err != nil {
		t.Fatalf("create dir1: %v", err)
	}
	dir2, err := dirSvc.Create(ctx, wsAID, spaceAID, adminActor, directives.CreateRequest{Name: "Dir Two"})
	if err != nil {
		t.Fatalf("create dir2: %v", err)
	}
	dirArch, err := dirSvc.Create(ctx, wsAID, spaceAID, adminActor, directives.CreateRequest{Name: "Dir Archived"})
	if err != nil {
		t.Fatalf("create dirArch: %v", err)
	}
	dir1ID := dir1.ID
	dir2ID := dir2.ID
	dirArchID := dirArch.ID

	// Master node in dir1 -> propose needs_review.
	master1ID := uuid.MustParse(dir1.MasterNodeID)
	if _, err := verSvc.Propose(ctx, wsAID, spaceAID, graphAID, master1ID, adminActor, verification.ProposeRequest{Reason: "Review master"}); err != nil {
		t.Fatalf("propose master1: %v", err)
	}

	// Node 1 in dir1 (rule) -> propose -> verify -> re-propose (tests pending_since vs latest_verification + single row per node).
	n1, err := nodeSvc.CreateRoot(ctx, wsAID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		NodeType:    nodes.NodeTypeRule,
		Name:        "Rule Node 1",
		DirectiveID: &dir1ID,
	})
	if err != nil {
		t.Fatalf("create n1: %v", err)
	}
	n1ID := uuid.MustParse(n1.ID)
	if _, err := verSvc.Propose(ctx, wsAID, spaceAID, graphAID, n1ID, adminActor, verification.ProposeRequest{Reason: "First proposal"}); err != nil {
		t.Fatalf("first propose n1: %v", err)
	}
	if _, err := verSvc.Decide(ctx, wsAID, spaceAID, graphAID, n1ID, adminActor, verification.DecideRequest{ToState: "verified", Reason: "Approved once"}); err != nil {
		t.Fatalf("verify n1: %v", err)
	}
	secondProp, err := verSvc.Propose(ctx, wsAID, spaceAID, graphAID, n1ID, adminActor, verification.ProposeRequest{Reason: "Re-review requested"})
	if err != nil {
		t.Fatalf("second propose n1: %v", err)
	}
	if _, err := provSvc.Record(ctx, wsAID, spaceAID, graphAID, n1ID, adminActor, provenance.CreateRequest{
		NodeVersion: n1.NodeVersion,
		OriginType:  "external_doc",
		SourceRef:   "RFC-999",
		Note:        "Imported rule",
	}); err != nil {
		t.Fatalf("record prov n1: %v", err)
	}

	// Node 2 in dir2 (documentation) -> propose needs_review (denied for collaborator).
	n2, err := nodeSvc.CreateRoot(ctx, wsAID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		NodeType:    nodes.NodeTypeDocumentation,
		Name:        "Secret Dir2 Doc",
		DirectiveID: &dir2ID,
	})
	if err != nil {
		t.Fatalf("create n2: %v", err)
	}
	n2ID := uuid.MustParse(n2.ID)
	if _, err := verSvc.Propose(ctx, wsAID, spaceAID, graphAID, n2ID, adminActor, verification.ProposeRequest{Reason: "Secret review"}); err != nil {
		t.Fatalf("propose n2: %v", err)
	}

	// Node in dirArch -> propose needs_review, then archive directive.
	nArchDir, err := nodeSvc.CreateRoot(ctx, wsAID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		NodeType:    nodes.NodeTypeFeature,
		Name:        "Under Archived Dir",
		DirectiveID: &dirArchID,
	})
	if err != nil {
		t.Fatalf("create nArchDir: %v", err)
	}
	nArchDirID := uuid.MustParse(nArchDir.ID)
	if _, err := verSvc.Propose(ctx, wsAID, spaceAID, graphAID, nArchDirID, adminActor, verification.ProposeRequest{Reason: "Before archive"}); err != nil {
		t.Fatalf("propose nArchDir: %v", err)
	}
	if _, err := dirSvc.Archive(ctx, wsAID, spaceAID, uuid.MustParse(dirArchID), adminActor); err != nil {
		t.Fatalf("archive dirArch: %v", err)
	}

	// P8-06: Archived-Directive guard rejects canonical Propose AND Decide with 409.
	if _, err := verSvc.Propose(ctx, wsAID, spaceAID, graphAID, nArchDirID, adminActor, verification.ProposeRequest{Reason: "After archive"}); err == nil {
		t.Fatalf("expected Propose under archived directive to fail")
	} else if ae, ok := shared.AsAppError(err); !ok || ae.HTTPStatus != http.StatusConflict {
		t.Fatalf("expected 409 CONFLICT on Propose under archived directive, got %v", err)
	}
	if _, err := verSvc.Decide(ctx, wsAID, spaceAID, graphAID, nArchDirID, adminActor, verification.DecideRequest{ToState: "verified"}); err == nil {
		t.Fatalf("expected Decide under archived directive to fail")
	} else if ae, ok := shared.AsAppError(err); !ok || ae.HTTPStatus != http.StatusConflict {
		t.Fatalf("expected 409 CONFLICT on Decide under archived directive, got %v", err)
	}

	// Draft node (excluded) and archived node (excluded).
	if _, err := nodeSvc.CreateRoot(ctx, wsAID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		NodeType:    nodes.NodeTypeReference,
		Name:        "Draft Node",
		DirectiveID: &dir1ID,
	}); err != nil {
		t.Fatalf("create draft node: %v", err)
	}
	nArchNode, err := nodeSvc.CreateRoot(ctx, wsAID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		NodeType:    nodes.NodeTypeReference,
		Name:        "Archived Node",
		DirectiveID: &dir1ID,
	})
	if err != nil {
		t.Fatalf("create nArchNode: %v", err)
	}
	nArchNodeID := uuid.MustParse(nArchNode.ID)
	if _, err := verSvc.Propose(ctx, wsAID, spaceAID, graphAID, nArchNodeID, adminActor, verification.ProposeRequest{Reason: "Review"}); err != nil {
		t.Fatalf("propose nArchNode: %v", err)
	}
	if _, err := nodeSvc.ArchiveOrDelete(ctx, wsAID, spaceAID, graphAID, nArchNodeID, adminActor, false, false); err != nil {
		t.Fatalf("archive nArchNode: %v", err)
	}

	// Archive spaceAArch for 409 test.
	if _, err := spaceSvc.Archive(ctx, wsAID, spaceAArchID, adminActor); err != nil {
		t.Fatalf("archive spaceAArch: %v", err)
	}

	// Explicit DENY on dir2 verification.read for collaborator.
	collabIDStr := collabID.String()
	if _, err := accessSvc.Upsert(ctx, wsAID, spaceAID, adminActor, access.UpsertRequest{
		PrincipalType: "collaborator",
		PrincipalID:   collabIDStr,
		DirectiveID:   &dir2ID,
		Capability:    string(verification.CapVerificationRead),
		Effect:        "deny",
	}); err != nil {
		t.Fatalf("upsert deny grant on dir2: %v", err)
	}

	queueURL := fmt.Sprintf("/api/v1/workspaces/%s/context-spaces/%s/verification/queue", wsA.ID, spaceA.ID)

	// Admin sees master1, n1, n2 (3 items; excludes draft, archived node, archived directive; single row for n1).
	resp, raw := doJSONRequest(t, application, http.MethodGet, queueURL, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("admin queue expected 200, got %d: %s", resp.StatusCode, string(raw))
	}
	var qResp struct {
		Data verification.QueuePageDTO `json:"data"`
	}
	if err := json.Unmarshal(raw, &qResp); err != nil {
		t.Fatalf("decode queue: %v", err)
	}
	if qResp.Data.Total != 3 || len(qResp.Data.Items) != 3 {
		t.Fatalf("admin expected total=3 items=3, got total=%d len=%d", qResp.Data.Total, len(qResp.Data.Items))
	}
	var sawMaster, sawProv, sawLatestVer bool
	for _, it := range qResp.Data.Items {
		if it.NodeID == master1ID.String() && it.IsMasterNode {
			sawMaster = true
		}
		if it.NodeID == n1ID.String() {
			if it.LatestProvenance != nil && it.LatestProvenance.SourceRef == "RFC-999" {
				sawProv = true
			}
			if it.LatestVerification != nil && it.LatestVerification.ID == secondProp.ID && it.PendingSince.Truncate(time.Microsecond).Equal(secondProp.CreatedAt.Truncate(time.Microsecond)) {
				sawLatestVer = true
			}
		}
	}
	if !sawMaster || !sawProv || !sawLatestVer {
		t.Fatalf("queue assertions failed: sawMaster=%v sawProv=%v sawLatestVer=%v", sawMaster, sawProv, sawLatestVer)
	}

	// Collaborator with DENY on dir2 sees ONLY master1 and n1 (total=2, zero leakage of n2).
	resp, raw = doJSONRequest(t, application, http.MethodGet, queueURL, nil, nil, collabCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("collab queue expected 200, got %d: %s", resp.StatusCode, string(raw))
	}
	if err := json.Unmarshal(raw, &qResp); err != nil {
		t.Fatalf("decode collab queue: %v", err)
	}
	if qResp.Data.Total != 2 || len(qResp.Data.Items) != 2 {
		t.Fatalf("collab expected total=2 (dir2 denied), got total=%d len=%d", qResp.Data.Total, len(qResp.Data.Items))
	}
	for _, it := range qResp.Data.Items {
		if it.NodeID == n2ID.String() {
			t.Fatalf("security leak: denied dir2 node appeared in collaborator queue")
		}
	}

	// Pagination check (limit=1 offset=1).
	resp, raw = doJSONRequest(t, application, http.MethodGet, queueURL+"?limit=1&offset=1", nil, nil, collabCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("paged queue expected 200, got %d", resp.StatusCode)
	}
	if err := json.Unmarshal(raw, &qResp); err != nil {
		t.Fatalf("decode paged queue: %v", err)
	}
	if qResp.Data.Total != 2 || len(qResp.Data.Items) != 1 || qResp.Data.Limit != 1 || qResp.Data.Offset != 1 {
		t.Fatalf("unexpected paged queue: %+v", qResp.Data)
	}

	// Viewer can read queue (200) but cannot decide (403).
	resp, _ = doJSONRequest(t, application, http.MethodGet, queueURL, nil, nil, viewerCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("viewer queue expected 200, got %d", resp.StatusCode)
	}
	decideURL := fmt.Sprintf("/api/v1/workspaces/%s/context-spaces/%s/graphs/%s/nodes/%s/verification/decide", wsA.ID, spaceA.ID, spaceA.Graph.ID, n1.ID)
	viewerCSRF := map[string]string{}
	for _, ck := range viewerCookies {
		if ck.Name == "rfz_csrf" {
			viewerCSRF["X-CSRF-Token"] = ck.Value
		}
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, decideURL, map[string]any{"to_state": "verified"}, viewerCSRF, viewerCookies)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("viewer decide expected 403, got %d", resp.StatusCode)
	}

	// verification_state override rejected (422).
	resp, _ = doJSONRequest(t, application, http.MethodGet, queueURL+"?verification_state=verified", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 on verification_state override, got %d", resp.StatusCode)
	}

	// node_type filter works.
	resp, raw = doJSONRequest(t, application, http.MethodGet, queueURL+"?node_type=rule", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("node_type filter expected 200, got %d: %s", resp.StatusCode, string(raw))
	}
	if err := json.Unmarshal(raw, &qResp); err != nil {
		t.Fatalf("decode filtered queue: %v", err)
	}
	if qResp.Data.Total != 1 || qResp.Data.Items[0].NodeID != n1.ID {
		t.Fatalf("expected 1 rule node, got %+v", qResp.Data)
	}

	// Archived space queue returns 409 CONFLICT.
	archQueueURL := fmt.Sprintf("/api/v1/workspaces/%s/context-spaces/%s/verification/queue", wsA.ID, spaceAArch.ID)
	resp, _ = doJSONRequest(t, application, http.MethodGet, archQueueURL, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 on archived space queue, got %d", resp.StatusCode)
	}

	// --- Test P8-05 Observatory Context Space Filtering ---
	agentID := uuid.New()
	if err := application.DB.Create(&mcpagents.McpAgent{
		ID:          agentID,
		WorkspaceID: wsAID,
		OwnerUserID: adminID,
		Name:        "P8B2 Obs Agent",
		Transport:   mcpagents.TransportHTTPLoopback,
		Status:      mcpagents.AgentStatusActive,
		CreatedAt:   now,
		UpdatedAt:   now,
	}).Error; err != nil {
		t.Fatalf("seed agent: %v", err)
	}
	events := []mcpagents.McpRequestEvent{
		{ID: uuid.New(), RequestID: "o1", CorrelationID: "c1", AgentID: &agentID, WorkspaceID: &wsAID, ContextSpaceID: &spaceAID, Method: "tools/call", ToolName: "referenzo_get_node", TransportOutcome: "succeeded", Outcome: mcpagents.OutcomeSucceeded, StartedAt: now},
		{ID: uuid.New(), RequestID: "o2", CorrelationID: "c2", AgentID: &agentID, WorkspaceID: &wsAID, ContextSpaceID: &spaceAID, Method: "tools/call", ToolName: "referenzo_get_node", TransportOutcome: "succeeded", Outcome: mcpagents.OutcomeFailed, ErrorCode: "NOT_FOUND", StartedAt: now},
		{ID: uuid.New(), RequestID: "o3", CorrelationID: "c3", AgentID: &agentID, WorkspaceID: &wsAID, ContextSpaceID: &spaceAID, Method: "initialize", TransportOutcome: "succeeded", Outcome: mcpagents.OutcomeSucceeded, StartedAt: now},
		{ID: uuid.New(), RequestID: "o4", CorrelationID: "c4", AgentID: &agentID, WorkspaceID: &wsAID, ContextSpaceID: nil, Method: "tools/call", ToolName: "referenzo_whoami", TransportOutcome: "succeeded", Outcome: mcpagents.OutcomeSucceeded, StartedAt: now},
	}
	if err := application.DB.Create(&events).Error; err != nil {
		t.Fatalf("seed events: %v", err)
	}

	spaceAIDStr := spaceAID.String()
	if _, err := accessSvc.Upsert(ctx, wsAID, spaceAID, adminActor, access.UpsertRequest{
		PrincipalType: "collaborator",
		PrincipalID:   collabIDStr,
		SpaceID:       &spaceAIDStr,
		Capability:    "context_space.read",
		Effect:        "deny",
	}); err != nil {
		t.Fatalf("upsert deny grant on spaceA: %v", err)
	}

	obsSummaryURL := fmt.Sprintf("/api/v1/workspaces/%s/observatory/summary", wsA.ID)
	obsActivityURL := fmt.Sprintf("/api/v1/workspaces/%s/observatory/activity", wsA.ID)

	resp, raw = doJSONRequest(t, application, http.MethodGet, obsSummaryURL, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("ws summary expected 200, got %d: %s", resp.StatusCode, string(raw))
	}
	var sumResp struct {
		Data mcpagents.ObservatorySummaryDTO `json:"data"`
	}
	if err := json.Unmarshal(raw, &sumResp); err != nil {
		t.Fatalf("decode ws summary: %v", err)
	}
	if sumResp.Data.TotalRequests24h != 3 || sumResp.Data.ConnectionMetricsScope != "workspace" {
		t.Fatalf("unexpected ws summary: %+v", sumResp.Data)
	}

	resp, raw = doJSONRequest(t, application, http.MethodGet, obsSummaryURL+"?context_space_id="+spaceA.ID, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("space summary expected 200, got %d: %s", resp.StatusCode, string(raw))
	}
	if err := json.Unmarshal(raw, &sumResp); err != nil {
		t.Fatalf("decode space summary: %v", err)
	}
	if sumResp.Data.TotalRequests24h != 2 || sumResp.Data.ErrorCount24h != 1 || sumResp.Data.ContextSpaceID != spaceA.ID || sumResp.Data.ConnectionMetricsScope != "workspace" {
		t.Fatalf("unexpected space summary: %+v", sumResp.Data)
	}

	resp, raw = doJSONRequest(t, application, http.MethodGet, obsActivityURL+"?context_space_id="+spaceA.ID, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("space activity expected 200, got %d: %s", resp.StatusCode, string(raw))
	}
	var actResp struct {
		Data mcpagents.ActivityPageDTO `json:"data"`
	}
	if err := json.Unmarshal(raw, &actResp); err != nil {
		t.Fatalf("decode space activity: %v", err)
	}
	if len(actResp.Data.Items) != 3 {
		t.Fatalf("expected 3 spaceA activity rows (excluding NULL), got %d", len(actResp.Data.Items))
	}

	// Uniform 404 for nonexistent, cross-workspace, and denied context_space_id.
	for label, url := range map[string]string{
		"nonexistent_summary":     obsSummaryURL + "?context_space_id=" + uuid.NewString(),
		"cross_workspace_summary": obsSummaryURL + "?context_space_id=" + spaceBID.String(),
		"nonexistent_activity":    obsActivityURL + "?context_space_id=" + uuid.NewString(),
		"cross_ws_activity":       obsActivityURL + "?context_space_id=" + spaceBID.String(),
	} {
		r, _ := doJSONRequest(t, application, http.MethodGet, url, nil, nil, adminCookies)
		if r.StatusCode != http.StatusNotFound {
			t.Fatalf("%s: expected 404, got %d", label, r.StatusCode)
		}
	}
	if r, _ := doJSONRequest(t, application, http.MethodGet, obsSummaryURL+"?context_space_id="+spaceA.ID, nil, nil, collabCookies); r.StatusCode != http.StatusNotFound {
		t.Fatalf("denied collab summary: expected 404, got %d", r.StatusCode)
	}
	if r, _ := doJSONRequest(t, application, http.MethodGet, obsActivityURL+"?context_space_id="+spaceA.ID, nil, nil, collabCookies); r.StatusCode != http.StatusNotFound {
		t.Fatalf("denied collab activity: expected 404, got %d", r.StatusCode)
	}

	// Invalid UUID returns 422.
	if r, _ := doJSONRequest(t, application, http.MethodGet, obsSummaryURL+"?context_space_id=not-a-uuid", nil, nil, adminCookies); r.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("invalid uuid summary: expected 422, got %d", r.StatusCode)
	}
}
