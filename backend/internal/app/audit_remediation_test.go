package app

import (
	"bufio"
	"context"
	"errors"
	"net"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/shared"
)

func TestAuditRemediationContextSpaces(t *testing.T) {
	application := newTestApp(t, "audit_remediation_cs.db")
	ctx := context.Background()

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[*spaces.Service](shared.BeanContextSpaceService)
	spaceRepo, _ := shared.Resolve[*spaces.Repository](shared.BeanContextSpaceRepository)
	nodeSvc, _ := shared.Resolve[*nodes.Service](shared.BeanContextNodeService)
	nodeRepo, _ := shared.Resolve[*nodes.Repository](shared.BeanContextNodeRepository)

	adminID, _ := registerAndLoginTestUser(t, application, "aud-admin@example.com", "StrongPass#2026")
	ws, err := wsSvc.Create(ctx, adminID, workspaces.CreateWorkspaceRequest{Name: "Audit WS"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID := uuid.MustParse(ws.ID)
	actor, err := spaceSvc.ResolveHumanActor(ctx, wsID, adminID)
	if err != nil {
		t.Fatalf("resolve actor: %v", err)
	}

	csDTO, err := spaceSvc.Create(ctx, wsID, actor, spaces.CreateRequest{Name: "Audit Space"})
	if err != nil {
		t.Fatalf("create space: %v", err)
	}
	spaceID := uuid.MustParse(csDTO.ID)
	graphID := uuid.MustParse(csDTO.Graph.ID)

	root, err := nodeSvc.CreateRoot(ctx, wsID, spaceID, graphID, actor, nodes.CreateRequest{
		NodeType: nodes.NodeTypeFeature,
		Name:     "Root",
	})
	if err != nil {
		t.Fatalf("create root: %v", err)
	}
	rootID := uuid.MustParse(root.ID)

	child, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, rootID, actor, nodes.CreateRequest{
		NodeType: nodes.NodeTypeRequirement,
		Name:     "Child",
	})
	if err != nil {
		t.Fatalf("create child: %v", err)
	}
	childID := uuid.MustParse(child.ID)

	t.Run("AUD-002 metadata update cannot overwrite protected fields", func(t *testing.T) {
		now := time.Now().UTC()
		// Active node metadata update must ignore protected hierarchy/lifecycle fields.
		bogusParent := uuid.New()
		updatedNode, err := nodeRepo.Update(ctx, graphID, childID, map[string]any{
			"description": "new desc",
			"parent_id":   &bogusParent,
			"path":        "/tampered",
			"depth":       99,
			"status":      spaces.StatusArchived,
			"archived_at": now,
		}, true, now)
		if err != nil {
			t.Fatalf("update node: %v", err)
		}
		if updatedNode.Description != "new desc" {
			t.Fatalf("expected description updated, got %q", updatedNode.Description)
		}
		if updatedNode.Status != spaces.StatusActive || updatedNode.ArchivedAt != nil {
			t.Fatalf("expected node status/archived_at preserved, got status=%s", updatedNode.Status)
		}
		if updatedNode.ParentID == nil || *updatedNode.ParentID != rootID || updatedNode.Path != child.Path || updatedNode.Depth != child.Depth {
			t.Fatalf("expected hierarchy preserved, got parent=%v path=%s depth=%d", updatedNode.ParentID, updatedNode.Path, updatedNode.Depth)
		}

		// SEC-05: archived space and archived node must reject mutations.
		if _, _, err := spaceRepo.Archive(ctx, wsID, spaceID, now); err != nil {
			t.Fatalf("archive space: %v", err)
		}
		if _, _, err := spaceRepo.Update(ctx, wsID, spaceID, map[string]any{
			"description": "updated after archive",
			"updated_at":  now.Add(time.Second),
		}); err == nil {
			t.Fatalf("expected SEC-05 rejection when updating archived context space")
		}
		if _, _, err := spaceRepo.Restore(ctx, wsID, spaceID, now.Add(2*time.Second)); err != nil {
			t.Fatalf("restore space: %v", err)
		}
		if _, err := nodeRepo.ArchiveSubtree(ctx, graphID, childID, false, now.Add(3*time.Second)); err != nil {
			t.Fatalf("archive child: %v", err)
		}
		if _, err := nodeRepo.Update(ctx, graphID, childID, map[string]any{
			"description": "update archived node",
		}, true, now.Add(4*time.Second)); !errors.Is(err, nodes.ErrNodeArchived) {
			t.Fatalf("expected ErrNodeArchived updating archived node, got %v", err)
		}
	})

	t.Run("AUD-001 CreateWithParentCheck rejects archived parent inside tx", func(t *testing.T) {
		gBefore, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph: %v", err)
		}
		_, err = nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, childID, actor, nodes.CreateRequest{
			NodeType: nodes.NodeTypeRequirement,
			Name:     "Under Archived",
		})
		if err == nil {
			t.Fatal("expected error creating child under archived parent")
		}
		gAfter, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph after: %v", err)
		}
		if gAfter.GraphVersion != gBefore.GraphVersion {
			t.Fatalf("expected graph version unchanged on rollback (%d vs %d)", gAfter.GraphVersion, gBefore.GraphVersion)
		}
	})

	t.Run("AUD-003 Restore rejects hard-deleted parent with 409 Conflict", func(t *testing.T) {
		orphanRoot, err := nodeSvc.CreateRoot(ctx, wsID, spaceID, graphID, actor, nodes.CreateRequest{
			NodeType: nodes.NodeTypeFeature,
			Name:     "Orphan Parent",
		})
		if err != nil {
			t.Fatalf("create orphan parent: %v", err)
		}
		orphanParentID := uuid.MustParse(orphanRoot.ID)
		orphanChild, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, orphanParentID, actor, nodes.CreateRequest{
			NodeType: nodes.NodeTypeRequirement,
			Name:     "Orphan Child",
		})
		if err != nil {
			t.Fatalf("create orphan child: %v", err)
		}
		orphanChildID := uuid.MustParse(orphanChild.ID)
		if _, err := nodeRepo.ArchiveSubtree(ctx, graphID, orphanChildID, false, time.Now().UTC()); err != nil {
			t.Fatalf("archive orphan child: %v", err)
		}
		// P0 DB invariant: fk_node_parent_graph ON DELETE RESTRICT blocks hard-deleting
		// a parent node directly in PostgreSQL while children exist.
		if err := application.DB.Where("id = ?", orphanParentID.String()).Delete(&nodes.ContextNode{}).Error; err == nil {
			t.Fatal("expected PostgreSQL fk_node_parent_graph ON DELETE RESTRICT to block hard-deleting parent with children")
		}
	})

	t.Run("AUD-008 BulkUpdatePositions returns 400 on invalid UUID instead of panic", func(t *testing.T) {
		_, err := nodeSvc.BulkUpdatePositions(ctx, wsID, spaceID, graphID, actor, nodes.BulkUpdatePositionsRequest{
			Nodes: []nodes.PositionItem{
				{ID: "not-a-valid-uuid", PositionX: 10, PositionY: 20},
			},
		})
		if err == nil {
			t.Fatal("expected error for malformed UUID")
		}
		var appErr *shared.AppError
		if !errors.As(err, &appErr) || appErr.HTTPStatus != http.StatusBadRequest {
			t.Fatalf("expected 400 Bad Request, got %v", err)
		}
	})

	t.Run("AUD-001/002 concurrent metadata update vs create child stays consistent", func(t *testing.T) {
		gBefore, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph before: %v", err)
		}
		_, totalBefore, err := nodeRepo.List(ctx, graphID, nodes.ListQuery{ParentID: &rootID, IncludeArchived: true, Limit: 100})
		if err != nil {
			t.Fatalf("list children before: %v", err)
		}

		const iterations = 5
		var updateErrs, createErrs []error
		var errMu sync.Mutex
		var createdOK int64
		var updatedOK int64

		var wg sync.WaitGroup
		wg.Add(2)
		go func() {
			defer wg.Done()
			for i := 0; i < iterations; i++ {
				desc := "concurrent desc"
				if _, err := nodeSvc.Update(ctx, wsID, spaceID, graphID, rootID, actor, nodes.UpdateRequest{
					Description: &desc,
				}); err != nil {
					errMu.Lock()
					updateErrs = append(updateErrs, err)
					errMu.Unlock()
				} else {
					atomic.AddInt64(&updatedOK, 1)
				}
			}
		}()
		go func() {
			defer wg.Done()
			for i := 0; i < iterations; i++ {
				if _, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, rootID, actor, nodes.CreateRequest{
					NodeType: nodes.NodeTypeRequirement,
					Name:     "Concurrent Child",
				}); err != nil {
					errMu.Lock()
					createErrs = append(createErrs, err)
					errMu.Unlock()
				} else {
					atomic.AddInt64(&createdOK, 1)
				}
			}
		}()
		wg.Wait()

		if len(updateErrs) > 0 {
			t.Fatalf("unexpected metadata update errors: %v", updateErrs)
		}
		if len(createErrs) > 0 {
			t.Fatalf("unexpected create child errors: %v", createErrs)
		}

		refreshed, err := nodeSvc.Get(ctx, wsID, spaceID, graphID, rootID, actor)
		if err != nil {
			t.Fatalf("get root after concurrent ops: %v", err)
		}
		if refreshed.Status != spaces.StatusActive || refreshed.ParentID != nil || refreshed.Path != "/"+rootID.String() || refreshed.Depth != 0 {
			t.Fatalf("root hierarchy corrupted: %+v", refreshed)
		}
		if refreshed.Description != "concurrent desc" {
			t.Fatalf("expected final description preserved, got %q", refreshed.Description)
		}

		_, totalAfter, err := nodeRepo.List(ctx, graphID, nodes.ListQuery{ParentID: &rootID, IncludeArchived: true, Limit: 100})
		if err != nil {
			t.Fatalf("list children after: %v", err)
		}
		if totalAfter != totalBefore+createdOK {
			t.Fatalf("expected %d children after concurrent creates, got %d", totalBefore+createdOK, totalAfter)
		}

		gAfter, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph after: %v", err)
		}
		expectedVersion := gBefore.GraphVersion + createdOK + updatedOK
		if gAfter.GraphVersion != expectedVersion {
			t.Fatalf("expected graph_version=%d (before=%d + created=%d + updated=%d), got %d",
				expectedVersion, gBefore.GraphVersion, createdOK, updatedOK, gAfter.GraphVersion)
		}
	})
}

func TestAuditRemediationMcpAgentsAndShutdown(t *testing.T) {
	application := newTestApp(t, "audit_remediation_mcp.db")
	ctx := context.Background()

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	agentSvc, _ := shared.Resolve[*mcpagents.McpAgentService](shared.BeanMcpAgentService)
	agentRepo, _ := shared.Resolve[*mcpagents.McpAgentRepository](shared.BeanMcpAgentRepository)
	mcpServer, _ := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)

	adminID, _ := registerAndLoginTestUser(t, application, "aud-mcp@example.com", "StrongPass#2026")
	ws, err := wsSvc.Create(ctx, adminID, workspaces.CreateWorkspaceRequest{Name: "MCP Audit WS"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID := uuid.MustParse(ws.ID)

	created, err := agentSvc.Register(ctx, wsID, adminID, mcpagents.CreateAgentRequest{
		Name:      "Audit Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}
	agentID := uuid.MustParse(created.Agent.ID)

	now := time.Now().UTC()
	conn1 := &mcpagents.McpAgentConnection{
		ID:             uuid.New(),
		SessionID:      "sess-1",
		AgentID:        agentID,
		WorkspaceID:    wsID,
		OwnerUserID:    adminID,
		Transport:      mcpagents.TransportHTTPLoopback,
		Status:         mcpagents.ConnectionStatusInitialized,
		ClientName:     "old-client",
		ClientVersion:  "1.0",
		ConnectedAt:    now.Add(-10 * time.Minute),
		LastActivityAt: now.Add(-5 * time.Minute),
	}
	conn2 := &mcpagents.McpAgentConnection{
		ID:             uuid.New(),
		SessionID:      "sess-2",
		AgentID:        agentID,
		WorkspaceID:    wsID,
		OwnerUserID:    adminID,
		Transport:      mcpagents.TransportHTTPLoopback,
		Status:         mcpagents.ConnectionStatusInitialized,
		ClientName:     "new-client",
		ClientVersion:  "2.0",
		ConnectedAt:    now.Add(-2 * time.Minute),
		LastActivityAt: now,
	}
	if err := agentRepo.CreateConnection(ctx, conn1); err != nil {
		t.Fatalf("create conn1: %v", err)
	}
	if err := agentRepo.CreateConnection(ctx, conn2); err != nil {
		t.Fatalf("create conn2: %v", err)
	}

	t.Run("AUD-011 ListConnectionStatsByAgentIDs returns latest connection metadata", func(t *testing.T) {
		stats, err := agentRepo.ListConnectionStatsByAgentIDs(ctx, wsID, []string{agentID.String()})
		if err != nil {
			t.Fatalf("list stats: %v", err)
		}
		st := stats[agentID.String()]
		if st.ActiveCount != 2 {
			t.Fatalf("expected 2 active connections, got %d", st.ActiveCount)
		}
		if st.LatestClientName != "new-client" || st.LatestClientVersion != "2.0" {
			t.Fatalf("expected latest new-client 2.0, got %s %s", st.LatestClientName, st.LatestClientVersion)
		}
	})

	t.Run("AUD-012 MarkAgentDisconnectedIfIdle respects remaining active connections", func(t *testing.T) {
		if err := agentRepo.UpdateAgentStatus(ctx, agentID, mcpagents.AgentStatusActive, &now, now); err != nil {
			t.Fatalf("set active: %v", err)
		}
		if err := agentRepo.CloseConnection(ctx, conn1.SessionID, mcpagents.ConnectionStatusDisconnected, "", now); err != nil {
			t.Fatalf("close conn1: %v", err)
		}
		changed, err := agentRepo.MarkAgentDisconnectedIfIdle(ctx, agentID, now)
		if err != nil || changed {
			t.Fatalf("expected agent to remain active while conn2 live (changed=%v err=%v)", changed, err)
		}
		if err := agentRepo.CloseConnection(ctx, conn2.SessionID, mcpagents.ConnectionStatusDisconnected, "", now); err != nil {
			t.Fatalf("close conn2: %v", err)
		}
		changed, err = agentRepo.MarkAgentDisconnectedIfIdle(ctx, agentID, now)
		if err != nil || !changed {
			t.Fatalf("expected agent flipped to disconnected once idle (changed=%v err=%v)", changed, err)
		}
	})

	t.Run("AUD-010 EvictSession ignores mismatched connectionID", func(t *testing.T) {
		// Full cache-state assertions live in internal/modules/mcp_agents/server_mcp_agents_test.go.
		mcpServer.EvictSession("sess-2", conn1.ID)
	})

	t.Run("AUD-006 Shutdown waits for running reaper before closing DB", func(t *testing.T) {
		application.Config.MCPReaperEnabled = true
		application.Reaper.Interval = 20 * time.Millisecond
		application.StartReaper()
		if application.reaperDone == nil {
			t.Fatal("expected reaperDone to be initialized after StartReaper")
		}
		reaperDone := application.reaperDone

		shutCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		if err := application.Shutdown(shutCtx); err != nil {
			t.Fatalf("shutdown returned error: %v", err)
		}
		select {
		case <-reaperDone:
		default:
			t.Fatal("expected reaper goroutine to have exited when Shutdown returned")
		}
		if application.reaperDone != nil {
			t.Fatal("expected application.reaperDone cleared after graceful shutdown")
		}
	})
}

func TestAuditRemediationShutdownTimeoutKeepsDBOpen(t *testing.T) {
	application := newTestApp(t, "audit_shutdown_timeout.db")

	blocked := make(chan struct{})
	release := make(chan struct{})
	application.reaperStop = func() {}
	application.reaperDone = blocked
	go func() {
		<-release
		close(blocked)
	}()

	shortCtx, cancel := context.WithTimeout(context.Background(), 30*time.Millisecond)
	defer cancel()
	err := application.Shutdown(shortCtx)
	if err == nil {
		t.Fatal("expected Shutdown to return timeout error when reaper does not exit")
	}
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected context.DeadlineExceeded, got %v", err)
	}
	// DB must remain usable while the reaper is still unwinding.
	sqlDB, dbErr := application.DB.DB()
	if dbErr != nil {
		t.Fatalf("access sql.DB: %v", dbErr)
	}
	if pingErr := sqlDB.Ping(); pingErr != nil {
		t.Fatalf("expected DB to remain open after reaper shutdown timeout, got ping error: %v", pingErr)
	}
	if application.reaperDone == nil {
		t.Fatal("expected reaperDone preserved so a follow-up Shutdown can wait for completion")
	}

	close(release)
	finalCtx, finalCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer finalCancel()
	if err := application.Shutdown(finalCtx); err != nil {
		t.Fatalf("follow-up Shutdown failed: %v", err)
	}
}

func TestAuditRemediationSSELifecycle(t *testing.T) {
	application := newTestApp(t, "audit_sse_lifecycle.db")
	ctx := context.Background()

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	adminID, cookies := registerAndLoginTestUser(t, application, "aud-sse@example.com", "StrongPass#2026")
	ws, err := wsSvc.Create(ctx, adminID, workspaces.CreateWorkspaceRequest{Name: "SSE WS"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	serverDone := make(chan error, 1)
	go func() {
		serverDone <- application.Fiber.Listener(ln, fiber.ListenConfig{DisableStartupMessage: true})
	}()

	sseURL := "http://" + ln.Addr().String() + "/api/v1/workspaces/" + ws.ID + "/observatory/events"

	openStream := func(reqCtx context.Context) (*http.Response, *bufio.Reader) {
		req, reqErr := http.NewRequestWithContext(reqCtx, http.MethodGet, sseURL, nil)
		if reqErr != nil {
			t.Fatalf("build request: %v", reqErr)
		}
		for _, ck := range cookies {
			req.AddCookie(ck)
		}
		resp, doErr := http.DefaultClient.Do(req)
		if doErr != nil {
			t.Fatalf("open SSE stream: %v", doErr)
		}
		if resp.StatusCode != http.StatusOK {
			_ = resp.Body.Close()
			t.Fatalf("expected 200 SSE stream, got %d", resp.StatusCode)
		}
		reader := bufio.NewReader(resp.Body)
		for {
			line, readErr := reader.ReadString('\n')
			if readErr != nil {
				_ = resp.Body.Close()
				t.Fatalf("read initial connected frame: %v", readErr)
			}
			if strings.HasPrefix(line, "event: connected") {
				return resp, reader
			}
		}
	}

	// 1. Client disconnect terminates cleanly without hanging shutdown.
	reqCtx, cancelReq := context.WithCancel(context.Background())
	resp1, _ := openStream(reqCtx)
	cancelReq()
	_ = resp1.Body.Close()

	// 2. Active SSE stream terminates cleanly on Application.Shutdown.
	resp2, reader2 := openStream(context.Background())
	defer func() { _ = resp2.Body.Close() }()

	streamClosed := make(chan error, 1)
	go func() {
		for {
			_, readErr := reader2.ReadString('\n')
			if readErr != nil {
				streamClosed <- readErr
				return
			}
		}
	}()

	shutCtx, shutCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer shutCancel()
	if err := application.Shutdown(shutCtx); err != nil {
		t.Fatalf("Shutdown with active SSE stream failed: %v", err)
	}

	select {
	case err := <-streamClosed:
		_ = err
	case <-time.After(3 * time.Second):
		t.Fatal("active SSE stream did not close after Application.Shutdown")
	}

	select {
	case err := <-serverDone:
		_ = err
	case <-time.After(3 * time.Second):
		t.Fatal("HTTP listener goroutine did not exit after Shutdown")
	}
}
