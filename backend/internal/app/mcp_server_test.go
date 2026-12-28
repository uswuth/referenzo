package app_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/modules/auth"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

type bearerRoundTripper struct {
	token     string
	sessionID string
	base      http.RoundTripper
}

func (rt *bearerRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	clone := req.Clone(req.Context())
	if rt.token != "" {
		clone.Header.Set("Authorization", "Bearer "+rt.token)
	}
	if rt.sessionID != "" {
		clone.Header.Set("Mcp-Session-Id", rt.sessionID)
	}
	return rt.base.RoundTrip(clone)
}

func newMCPTestApp(t *testing.T) (*app.Application, *httptest.Server, *mcpagents.McpProtocolServer, mcpagents.McpAgentRepositoryInterface, mcpagents.McpAgentServiceInterface, mcpagents.EventPublisher, uuid.UUID, uuid.UUID) {
	t.Helper()
	cfg := config.Config{
		AppName:            "referenzo-mcp-test",
		AppVersion:         "0.1.0",
		Env:                "test",
		Host:               "127.0.0.1",
		Port:               "0",
		LogLevel:           "error",
		DBDriver:           "sqlite",
		DatabasePath:       filepath.Join(t.TempDir(), "mcp-test.db"),
		CORSOrigins:        []string{"http://localhost:5173"},
		DBMaxOpenConns:     1,
		DBMaxIdleConns:     1,
		JWTSecret:          "test-secret-key-must-be-at-least-32-bytes-long",
		JWTIssuer:          "referenzo",
		JWTAudience:        "referenzo-api",
		AbsoluteSessionTTL: 90 * 24 * time.Hour,
		CookieSameSite:     "Lax",
	}

	application, err := app.New(cfg)
	if err != nil {
		t.Fatalf("app.New failed: %v", err)
	}
	t.Cleanup(func() { _ = application.Shutdown(context.Background()) })

	mcpServer, err := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)
	if err != nil {
		t.Fatalf("resolve mcpServer: %v", err)
	}
	repo, err := shared.Resolve[mcpagents.McpAgentRepositoryInterface](shared.BeanMcpAgentRepository)
	if err != nil {
		t.Fatalf("resolve mcp repo: %v", err)
	}
	svc, err := shared.Resolve[mcpagents.McpAgentServiceInterface](shared.BeanMcpAgentService)
	if err != nil {
		t.Fatalf("resolve mcp svc: %v", err)
	}
	events, err := shared.Resolve[mcpagents.EventPublisher](shared.BeanMcpEventPublisher)
	if err != nil {
		t.Fatalf("resolve mcp events: %v", err)
	}
	wsSvc, err := shared.Resolve[workspaces.WorkspaceServiceInterface](shared.BeanWorkspaceService)
	if err != nil {
		t.Fatalf("resolve ws svc: %v", err)
	}

	authSvc, err := shared.Resolve[auth.AuthServiceInterface](shared.BeanAuthService)
	if err != nil {
		t.Fatalf("resolve auth svc: %v", err)
	}
	ownerID, err := authSvc.Register(context.Background(), auth.RegisterRequest{
		FullName:    "MCP Test Owner",
		DisplayName: "Owner",
		Email:       "mcp-owner@referenzo.test",
		Password:    "StrongPass#2026!",
	}, "127.0.0.1", "go-test")
	if err != nil {
		t.Fatalf("register owner: %v", err)
	}
	if err := application.DB.Exec("UPDATE user_emails SET verified = ?, verified_at = ? WHERE user_id = ?", true, time.Now().UTC(), ownerID.String()).Error; err != nil {
		t.Fatalf("verify owner email: %v", err)
	}
	if err := application.DB.Exec("UPDATE users SET status = ? WHERE id = ?", "active", ownerID.String()).Error; err != nil {
		t.Fatalf("activate owner user: %v", err)
	}
	ws, err := wsSvc.Create(context.Background(), ownerID, workspaces.CreateWorkspaceRequest{
		Name: "MCP Test Workspace",
	})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID, err := uuid.Parse(ws.ID)
	if err != nil {
		t.Fatalf("parse workspace id: %v", err)
	}

	ts := httptest.NewServer(mcpServer.HTTPHandler())
	t.Cleanup(ts.Close)

	return application, ts, mcpServer, repo, svc, events, ownerID, wsID
}

func connectMCPClient(t *testing.T, endpoint, token, name, version string) (*mcp.ClientSession, string) {
	t.Helper()
	client := mcp.NewClient(&mcp.Implementation{
		Name:    name,
		Title:   name + " Client",
		Version: version,
	}, nil)
	transport := &mcp.StreamableClientTransport{
		Endpoint: endpoint,
		HTTPClient: &http.Client{
			Transport: &bearerRoundTripper{
				token: token,
				base:  http.DefaultTransport,
			},
		},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	session, err := client.Connect(ctx, transport, nil)
	if err != nil {
		t.Fatalf("mcp client connect failed: %v", err)
	}
	return session, session.ID()
}

func TestMCPServerAuthLifecycleIsolationAndEvents(t *testing.T) {
	_, ts, _, repo, svc, events, ownerID, wsID := newMCPTestApp(t)
	ctx := context.Background()

	// Subscribe to real-time events before connecting.
	eventCh, unsubscribe := events.Subscribe()
	defer unsubscribe()

	// 1. Missing and invalid credentials must return 401.
	for _, header := range []string{"", "Bearer invalid-token", "Bearer rfz_mcp_nonexistent"} {
		req, _ := http.NewRequest(http.MethodPost, ts.URL, strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"initialize"}`))
		req.Header.Set("Content-Type", "application/json")
		if header != "" {
			req.Header.Set("Authorization", header)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("auth test request failed: %v", err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusUnauthorized {
			t.Fatalf("expected 401 for header %q, got %d", header, resp.StatusCode)
		}
	}

	// Register Agent A (with context:read) and Agent B (without context:read).
	agentA, err := svc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Agent Alpha",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read", "nodes:inspect"},
	})
	if err != nil {
		t.Fatalf("register agent A: %v", err)
	}
	agentAID, _ := uuid.Parse(agentA.Agent.ID)

	agentB, err := svc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Agent Beta",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"search:query"},
	})
	if err != nil {
		t.Fatalf("register agent B: %v", err)
	}

	// 2. Real authenticated MCP initialize + two concurrent sessions for Agent A.
	sess1, sid1 := connectMCPClient(t, ts.URL, agentA.Secret, "claude-code", "1.4.0")
	sess2, sid2 := connectMCPClient(t, ts.URL, agentA.Secret, "cursor", "0.49.0")
	if sid1 == "" || sid2 == "" || sid1 == sid2 {
		t.Fatalf("expected distinct non-empty session IDs, got sid1=%q sid2=%q", sid1, sid2)
	}

	// Verify initialize metadata persisted for both connections.
	conns, err := repo.ListConnectionsByAgent(ctx, wsID, agentAID, 10)
	if err != nil {
		t.Fatalf("ListConnectionsByAgent failed: %v", err)
	}
	if len(conns) != 2 {
		for i, c := range conns {
			t.Logf("conn[%d]: sid=%q status=%q client=%q version=%q proto=%q", i, c.SessionID, c.Status, c.ClientName, c.ClientVersion, c.ProtocolVersion)
		}
		t.Fatalf("expected 2 connections for Agent A, got %d", len(conns))
	}
	seenClients := map[string]bool{}
	for _, c := range conns {
		if c.Status != mcpagents.ConnectionStatusInitialized {
			t.Fatalf("expected initialized status, got %s", c.Status)
		}
		seenClients[c.ClientName] = true
	}
	if !seenClients["claude-code"] || !seenClients["cursor"] {
		t.Fatalf("expected client names claude-code and cursor, got %+v", seenClients)
	}

	// 3. Call referenzo_whoami tool on sess1 -> succeeds with verified identity.
	res, err := sess1.CallTool(ctx, &mcp.CallToolParams{Name: "referenzo_whoami"})
	if err != nil {
		t.Fatalf("referenzo_whoami failed: %v", err)
	}
	if len(res.Content) == 0 {
		t.Fatalf("expected content in referenzo_whoami result")
	}
	txt, ok := res.Content[0].(*mcp.TextContent)
	if !ok {
		t.Fatalf("expected TextContent, got %T", res.Content[0])
	}
	var payload map[string]any
	if err := json.Unmarshal([]byte(txt.Text), &payload); err != nil {
		t.Fatalf("unmarshal whoami payload: %v", err)
	}
	if payload["agent_id"] != agentA.Agent.ID || payload["workspace_id"] != wsID.String() {
		t.Fatalf("unexpected whoami payload: %+v", payload)
	}
	if payload["client_declared_name"] != "claude-code" {
		t.Fatalf("expected client_declared_name=claude-code, got %+v", payload)
	}

	// 4. Cross-agent session hijacking must be rejected with 403 Forbidden.
	hijackReq, _ := http.NewRequest(http.MethodPost, ts.URL, strings.NewReader(`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`))
	hijackReq.Header.Set("Content-Type", "application/json")
	hijackReq.Header.Set("Authorization", "Bearer "+agentB.Secret)
	hijackReq.Header.Set("Mcp-Session-Id", sid1)
	hijackResp, err := http.DefaultClient.Do(hijackReq)
	if err != nil {
		t.Fatalf("hijack request failed: %v", err)
	}
	_ = hijackResp.Body.Close()
	if hijackResp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for cross-agent session reuse, got %d", hijackResp.StatusCode)
	}

	// 5. Scope enforcement: Agent B lacks context:read so referenzo_whoami must fail.
	sessB, _ := connectMCPClient(t, ts.URL, agentB.Secret, "custom-agent", "0.1.0")
	defer func() { _ = sessB.Close() }()
	toolRes, callErr := sessB.CallTool(ctx, &mcp.CallToolParams{Name: "referenzo_whoami"})
	if callErr == nil && (toolRes == nil || !toolRes.IsError) {
		t.Fatalf("expected permission error for Agent B without context:read scope")
	}

	// 6. Disconnecting sess1 leaves Agent A active (sess2 still open); closing sess2 flips to disconnected.
	_ = sess1.Close()
	activeCount, err := repo.CountActiveConnections(ctx, agentAID)
	if err != nil || activeCount != 1 {
		t.Fatalf("expected 1 active connection after closing sess1, got count=%d err=%v", activeCount, err)
	}
	_ = sess2.Close()
	activeCount, err = repo.CountActiveConnections(ctx, agentAID)
	if err != nil || activeCount != 0 {
		t.Fatalf("expected 0 active connections after closing sess2, got count=%d err=%v", activeCount, err)
	}

	// 7. Revoked credential must be rejected with 401.
	if err := svc.Revoke(ctx, wsID, agentAID, ownerID); err != nil {
		t.Fatalf("revoke agent A: %v", err)
	}
	revokedReq, _ := http.NewRequest(http.MethodPost, ts.URL, strings.NewReader(`{"jsonrpc":"2.0","id":3,"method":"initialize"}`))
	revokedReq.Header.Set("Content-Type", "application/json")
	revokedReq.Header.Set("Authorization", "Bearer "+agentA.Secret)
	revokedResp, err := http.DefaultClient.Do(revokedReq)
	if err != nil {
		t.Fatalf("revoked auth request failed: %v", err)
	}
	_ = revokedResp.Body.Close()
	if revokedResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for revoked credential, got %d", revokedResp.StatusCode)
	}

	// 8. Verify request events were persisted and real-time events published.
	reqEvents, err := repo.ListRecentRequestEvents(ctx, wsID, &agentAID, 20)
	if err != nil || len(reqEvents) == 0 {
		t.Fatalf("expected persisted request events for Agent A, got len=%d err=%v", len(reqEvents), err)
	}
	select {
	case evt := <-eventCh:
		if evt.Type == "" {
			t.Fatalf("expected non-empty event type")
		}
	case <-time.After(time.Second):
		t.Fatalf("expected real-time AgentEvent to be published")
	}
}
