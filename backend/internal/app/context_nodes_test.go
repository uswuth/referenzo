package app

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestContextNodesPhase3C2EndToEnd(t *testing.T) {
	application := newTestApp(t, "context_nodes.db")
	ctx := context.Background()

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	agentSvc, _ := shared.Resolve[*mcpagents.McpAgentService](shared.BeanMcpAgentService)
	csRepo, _ := shared.Resolve[*spaces.Repository](shared.BeanContextSpaceRepository)

	adminID, adminCookies := registerAndLoginTestUser(t, application, "cn-admin@example.com", "StrongPass#2026")
	collabID, collabCookies := registerAndLoginTestUser(t, application, "cn-collab@example.com", "StrongPass#2026")
	_, otherCookies := registerAndLoginTestUser(t, application, "cn-other@example.com", "StrongPass#2026")

	ws, err := wsSvc.Create(ctx, adminID, workspaces.CreateWorkspaceRequest{Name: "Node Workspace"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID := uuid.MustParse(ws.ID)

	if err := application.DB.Create(&workspaces.WorkspaceMember{
		ID:          uuid.New(),
		WorkspaceID: wsID,
		UserID:      collabID,
		Role:        workspaces.RoleMember,
		Status:      "active",
		JoinedAt:    time.Now().UTC(),
	}).Error; err != nil {
		t.Fatalf("add collaborator: %v", err)
	}

	createSpace := func(name string) spaces.DTO {
		resp, raw := doJSONRequest(t, application, http.MethodPost, "/api/v1/workspaces/"+ws.ID+"/context-spaces", map[string]any{
			"name": name,
		}, nil, adminCookies)
		if resp.StatusCode != http.StatusCreated {
			t.Fatalf("create space %s failed %d: %s", name, resp.StatusCode, string(raw))
		}
		var env struct {
			Data spaces.DTO `json:"data"`
		}
		_ = json.Unmarshal(raw, &env)
		return env.Data
	}

	eng := createSpace("Engineering")
	mkt := createSpace("Marketing")

	engNodes := fmt.Sprintf("/api/v1/workspaces/%s/context-spaces/%s/graphs/%s/nodes", ws.ID, eng.ID, eng.Graph.ID)
	mktNodes := fmt.Sprintf("/api/v1/workspaces/%s/context-spaces/%s/graphs/%s/nodes", ws.ID, mkt.ID, mkt.Graph.ID)

	decodeNode := func(raw []byte) nodes.DTO {
		var env struct {
			Data nodes.DTO `json:"data"`
		}
		if err := json.Unmarshal(raw, &env); err != nil {
			t.Fatalf("decode node DTO: %v (raw=%s)", err, string(raw))
		}
		return env.Data
	}

	decodePage := func(raw []byte) nodes.PageDTO {
		var env struct {
			Data nodes.PageDTO `json:"data"`
		}
		if err := json.Unmarshal(raw, &env); err != nil {
			t.Fatalf("decode node page DTO: %v (raw=%s)", err, string(raw))
		}
		return env.Data
	}

	// Verify indexes exist on context_nodes.
	var idxRows []struct {
		Name string
	}
	if err := application.DB.Raw("SELECT indexname AS name FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'context_nodes'").Scan(&idxRows).Error; err != nil {
		t.Fatalf("pg_indexes query failed: %v", err)
	}
	idxNames := map[string]bool{}
	for _, r := range idxRows {
		idxNames[r.Name] = true
	}
	for _, expected := range []string{
		"idx_node_graph_slug",
		"idx_node_graph_parent_order",
		"idx_node_space_graph",
		"idx_node_graph_path",
		"idx_node_graph_status",
		"idx_node_graph_type",
	} {
		if !idxNames[expected] {
			t.Fatalf("expected index %q on context_nodes, found %+v", expected, idxNames)
		}
	}

	// 1. Invalid node_type rejected.
	resp, _ := doJSONRequest(t, application, http.MethodPost, engNodes, map[string]any{
		"node_type": "invalid_kind",
		"name":      "Bad Node",
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 for invalid node_type, got %d", resp.StatusCode)
	}

	// 2. Create multiple roots and nested children.
	resp, raw := doJSONRequest(t, application, http.MethodPost, engNodes, map[string]any{
		"node_type":   "feature",
		"name":        "Frontend",
		"description": "UI architecture",
		"position_x":  100,
		"position_y":  120,
		"metadata":    map[string]any{"team": "web"},
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create Frontend failed %d: %s", resp.StatusCode, string(raw))
	}
	frontend := decodeNode(raw)
	if frontend.Depth != 0 || frontend.Path != "/"+frontend.ID || frontend.ParentID != nil {
		t.Fatalf("unexpected root hierarchy: %+v", frontend)
	}

	resp, raw = doJSONRequest(t, application, http.MethodPost, engNodes, map[string]any{
		"node_type": "feature",
		"name":      "Backend",
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create Backend failed %d: %s", resp.StatusCode, string(raw))
	}
	backend := decodeNode(raw)

	resp, raw = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+frontend.ID+"/children", map[string]any{
		"node_type": "requirement",
		"name":      "Authentication",
	}, nil, collabCookies)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("collaborator create child failed %d: %s", resp.StatusCode, string(raw))
	}
	authNode := decodeNode(raw)
	if authNode.Depth != 1 || authNode.Path != frontend.Path+"/"+authNode.ID {
		t.Fatalf("unexpected child hierarchy: %+v", authNode)
	}
	if authNode.CreatedByType != secid.ActorCollaborator || authNode.CreatedBy != collabID.String() {
		t.Fatalf("expected collaborator actor attribution, got %s/%s", authNode.CreatedByType, authNode.CreatedBy)
	}

	resp, raw = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+authNode.ID+"/children", map[string]any{
		"node_type": "rule",
		"name":      "JWT Rotation",
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create JWT Rotation failed %d: %s", resp.StatusCode, string(raw))
	}
	jwtNode := decodeNode(raw)
	if jwtNode.Depth != 2 || jwtNode.Path != authNode.Path+"/"+jwtNode.ID {
		t.Fatalf("unexpected grandchild hierarchy: %+v", jwtNode)
	}

	resp, raw = doJSONRequest(t, application, http.MethodPost, mktNodes, map[string]any{
		"node_type": "documentation",
		"name":      "Brand Guide",
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create Brand Guide failed %d: %s", resp.StatusCode, string(raw))
	}
	brandNode := decodeNode(raw)

	// 3. Rename preserves slug and path.
	resp, raw = doJSONRequest(t, application, http.MethodPatch, engNodes+"/"+frontend.ID, map[string]any{
		"name":      "Web Frontend",
		"node_type": "design",
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("rename Frontend failed %d: %s", resp.StatusCode, string(raw))
	}
	renamedFE := decodeNode(raw)
	if renamedFE.Name != "Web Frontend" || renamedFE.Slug != "frontend" || renamedFE.NodeType != nodes.NodeTypeDesign || renamedFE.Path != frontend.Path {
		t.Fatalf("unexpected renamed node: %+v", renamedFE)
	}

	// 4. Ancestor & descendant queries.
	resp, raw = doJSONRequest(t, application, http.MethodGet, engNodes+"/"+jwtNode.ID+"/ancestors", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get ancestors failed %d: %s", resp.StatusCode, string(raw))
	}
	var ancEnv struct {
		Data []nodes.DTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &ancEnv)
	if len(ancEnv.Data) != 2 || ancEnv.Data[0].ID != frontend.ID || ancEnv.Data[1].ID != authNode.ID {
		t.Fatalf("expected ancestors [Frontend, Auth], got %+v", ancEnv.Data)
	}

	resp, raw = doJSONRequest(t, application, http.MethodGet, engNodes+"/"+frontend.ID+"/descendants", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get descendants failed %d: %s", resp.StatusCode, string(raw))
	}
	descPage := decodePage(raw)
	if descPage.Total != 2 {
		t.Fatalf("expected 2 descendants under Frontend, got %d", descPage.Total)
	}

	// 5. Move subtree: move Authentication (with JWT Rotation child) from Frontend → Backend.
	resp, raw = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+authNode.ID+"/move", map[string]any{
		"parent_id":  backend.ID,
		"sort_order": 3,
	}, nil, collabCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("move Auth to Backend failed %d: %s", resp.StatusCode, string(raw))
	}
	movedAuth := decodeNode(raw)
	expectedAuthPath := backend.Path + "/" + authNode.ID
	if movedAuth.Path != expectedAuthPath || movedAuth.Depth != 1 || movedAuth.SortOrder != 3 {
		t.Fatalf("unexpected moved auth node: %+v", movedAuth)
	}
	resp, raw = doJSONRequest(t, application, http.MethodGet, engNodes+"/"+jwtNode.ID, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get jwtNode after move failed %d", resp.StatusCode)
	}
	movedJWT := decodeNode(raw)
	if movedJWT.Path != expectedAuthPath+"/"+jwtNode.ID || movedJWT.Depth != 2 {
		t.Fatalf("descendant path/depth not updated after move: %+v", movedJWT)
	}

	// 6. Move cycle prevention & cross-graph rejection.
	resp, _ = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+authNode.ID+"/move", map[string]any{
		"parent_id": authNode.ID,
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for self-move, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+authNode.ID+"/move", map[string]any{
		"parent_id": jwtNode.ID,
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for moving node into descendant, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+authNode.ID+"/move", map[string]any{
		"parent_id": brandNode.ID,
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for cross-graph move destination, got %d", resp.StatusCode)
	}

	// Move Auth back to root level.
	resp, raw = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+authNode.ID+"/move", map[string]any{
		"parent_id": nil,
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("move Auth to root failed %d: %s", resp.StatusCode, string(raw))
	}
	rootAuth := decodeNode(raw)
	if rootAuth.Depth != 0 || rootAuth.ParentID != nil || rootAuth.Path != "/"+authNode.ID {
		t.Fatalf("expected Auth at root, got %+v", rootAuth)
	}
	resp, raw = doJSONRequest(t, application, http.MethodGet, engNodes+"/"+jwtNode.ID, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get jwtNode after moving Auth to root failed %d", resp.StatusCode)
	}
	if decodeNode(raw).Depth != 1 {
		t.Fatalf("expected JWT Rotation depth 1 after moving Auth to root")
	}

	// 7. Bulk positioning.
	resp, raw = doJSONRequest(t, application, http.MethodPatch, engNodes+"/positions", map[string]any{
		"nodes": []map[string]any{
			{"id": frontend.ID, "position_x": 100, "position_y": 120},
			{"id": backend.ID, "position_x": 420, "position_y": 180, "width": 240, "height": 120},
		},
	}, nil, collabCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("bulk position update failed %d: %s", resp.StatusCode, string(raw))
	}
	var posEnv struct {
		Data nodes.BulkPositionsResultDTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &posEnv)
	if posEnv.Data.UpdatedCount != 1 || posEnv.Data.SkippedCount != 1 {
		t.Fatalf("expected updated=1 skipped=1, got %+v", posEnv.Data)
	}

	resp, _ = doJSONRequest(t, application, http.MethodPatch, engNodes+"/positions", map[string]any{
		"nodes": []map[string]any{
			{"id": backend.ID, "position_x": 500, "position_y": 200},
			{"id": brandNode.ID, "position_x": 600, "position_y": 200},
		},
	}, nil, adminCookies)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for cross-graph bulk position update, got %d", resp.StatusCode)
	}

	// 8. Archive, restore, and hard delete semantics.
	resp, _ = doJSONRequest(t, application, http.MethodDelete, engNodes+"/"+authNode.ID, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 archiving node with active child, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodDelete, engNodes+"/"+authNode.ID+"?cascade=true", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 cascade archiving Auth subtree, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+jwtNode.ID+"/restore", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 restoring child under archived parent, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+authNode.ID+"/restore", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 restoring Auth, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, engNodes+"/"+jwtNode.ID+"/restore", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 restoring JWT Rotation, got %d", resp.StatusCode)
	}

	resp, _ = doJSONRequest(t, application, http.MethodDelete, engNodes+"/"+authNode.ID+"?hard=true", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 hard deleting parent without cascade, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodDelete, engNodes+"/"+authNode.ID+"?hard=true&cascade=true", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 hard deleting subtree with cascade, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodGet, engNodes+"/"+jwtNode.ID, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected orphaned child to be deleted, got %d", resp.StatusCode)
	}

	// 9. Agent authorization & isolation.
	readAgent, err := agentSvc.Register(ctx, wsID, adminID, mcpagents.CreateAgentRequest{
		Name:      "Node Reader",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"nodes:inspect"},
	})
	if err != nil {
		t.Fatalf("register read agent: %v", err)
	}
	writeAgent, err := agentSvc.Register(ctx, wsID, adminID, mcpagents.CreateAgentRequest{
		Name:      "Node Writer",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"nodes:inspect", "nodes:write"},
	})
	if err != nil {
		t.Fatalf("register write agent: %v", err)
	}

	readHdr := map[string]string{"Authorization": "Bearer " + readAgent.Secret}
	writeHdr := map[string]string{"Authorization": "Bearer " + writeAgent.Secret}

	resp, _ = doJSONRequest(t, application, http.MethodGet, engNodes, nil, readHdr, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected read agent 200 listing nodes, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, engNodes, map[string]any{
		"node_type": "reference",
		"name":      "Denied",
	}, readHdr, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected read agent 403 creating node, got %d", resp.StatusCode)
	}
	resp, raw = doJSONRequest(t, application, http.MethodPost, engNodes, map[string]any{
		"node_type": "reference",
		"name":      "Agent Ref",
	}, writeHdr, nil)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected write agent 201 creating node, got %d: %s", resp.StatusCode, string(raw))
	}
	agentCreated := decodeNode(raw)
	if agentCreated.CreatedByType != secid.ActorAgent || agentCreated.CreatedBy != writeAgent.Agent.ID {
		t.Fatalf("expected agent attribution, got %s/%s", agentCreated.CreatedByType, agentCreated.CreatedBy)
	}

	resp, _ = doJSONRequest(t, application, http.MethodGet, engNodes, nil, nil, otherCookies)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected cross-workspace user 403, got %d", resp.StatusCode)
	}
	wrongGraphURL := fmt.Sprintf("/api/v1/workspaces/%s/context-spaces/%s/graphs/%s/nodes", ws.ID, eng.ID, mkt.Graph.ID)
	resp, _ = doJSONRequest(t, application, http.MethodGet, wrongGraphURL, nil, nil, adminCookies)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for wrong graph/space pair, got %d", resp.StatusCode)
	}

	// 10. Graph version bumped on mutations.
	updatedGraph, err := csRepo.FindGraphBySpaceID(ctx, uuid.MustParse(eng.ID))
	if err != nil || updatedGraph.GraphVersion <= 1 {
		t.Fatalf("expected graph_version > 1 after node mutations, got %+v err=%v", updatedGraph, err)
	}

	// 11. Bounded pagination check.
	resp, raw = doJSONRequest(t, application, http.MethodGet, engNodes+"?limit=2&offset=0", nil, nil, adminCookies)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("paginated list failed %d", resp.StatusCode)
	}
	paged := decodePage(raw)
	if len(paged.Items) != 2 || paged.Total < 3 || paged.Limit != 2 {
		t.Fatalf("unexpected pagination result: len=%d total=%d limit=%d", len(paged.Items), paged.Total, paged.Limit)
	}
}
