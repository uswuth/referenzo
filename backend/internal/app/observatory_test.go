package app

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/modules/identity"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

func TestObservatoryEndToEndIsolationReplayReaperAndPersistence(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "observatory.db")

	cfg := config.Config{
		AppName:               "referenzo",
		AppVersion:            "0.1.0",
		Env:                   "test",
		Host:                  "127.0.0.1",
		Port:                  "0",
		LogLevel:              "error",
		DBDriver:              "sqlite",
		DatabasePath:          dbPath,
		CORSOrigins:           []string{"http://localhost:5173"},
		DBMaxOpenConns:        1,
		DBMaxIdleConns:        1,
		DBConnMaxLife:         time.Minute,
		JWTSecret:             "test-secret-key-for-observatory-suite-123456",
		JWTIssuer:             "referenzo-test",
		JWTAudience:           "referenzo-test-api",
		AccessTokenTTL:        15 * time.Minute,
		SessionTTL:            24 * time.Hour,
		AbsoluteSessionTTL:    90 * 24 * time.Hour,
		RefreshTokenTTL:       24 * time.Hour,
		CookieSameSite:        "Lax",
		AuthMaxFailedAttempts: 5,
		AuthLockoutDuration:   15 * time.Minute,
		AuthRateLimitPerMin:   100,
		MCPStaleThreshold:     5 * time.Minute,
		MCPReaperInterval:     time.Minute,
		MCPReaperEnabled:      false,
		MCPActivityRetention:  24 * time.Hour,
	}

	application, err := New(cfg)
	if err != nil {
		t.Fatalf("app.New failed: %v", err)
	}
	activeApp := application
	t.Cleanup(func() {
		if activeApp != nil {
			_ = activeApp.Shutdown(context.Background())
		}
	})

	ctx := context.Background()

	// Create owner A + workspace A + agent A.
	ownerAID, cookiesA := registerAndLoginTestUser(t, application, "obs-a@example.com", "StrongPass#2026")
	wsSvc, err := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	if err != nil {
		t.Fatalf("resolve workspace service: %v", err)
	}
	wsA, err := wsSvc.Create(ctx, ownerAID, workspaces.CreateWorkspaceRequest{Name: "Workspace A"})
	if err != nil {
		t.Fatalf("create workspace A: %v", err)
	}
	wsAID := uuid.MustParse(wsA.ID)

	agentSvc, err := shared.Resolve[*mcpagents.McpAgentService](shared.BeanMcpAgentService)
	if err != nil {
		t.Fatalf("resolve mcp agent service: %v", err)
	}
	createdA, err := agentSvc.Register(ctx, wsAID, ownerAID, mcpagents.CreateAgentRequest{
		Name:      "Observatory Test Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read", "nodes:inspect"},
	})
	if err != nil {
		t.Fatalf("register agent A: %v", err)
	}

	// Create user B (separate tenant / workspace).
	_, cookiesB := registerAndLoginTestUser(t, application, "obs-b@example.com", "StrongPass#2026")

	// Start real HTTP server for /mcp Streamable HTTP client.
	mcpSrv, err := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)
	if err != nil {
		t.Fatalf("resolve mcp protocol server: %v", err)
	}
	ts := httptest.NewServer(mcpSrv.HTTPHandler())
	defer ts.Close()

	// Connect real MCP client with valid rfz_mcp_* credential.
	httpClient := &http.Client{
		Transport: bearerRoundTripper{token: createdA.Secret, base: http.DefaultTransport},
	}
	client := mcp.NewClient(&mcp.Implementation{Name: "obs-client", Version: "1.2.3"}, nil)
	session, err := client.Connect(ctx, &mcp.StreamableClientTransport{
		Endpoint:   ts.URL,
		HTTPClient: httpClient,
	}, nil)
	if err != nil {
		t.Fatalf("mcp client connect failed: %v", err)
	}

	// Invoke referenzo_whoami.
	res, err := session.CallTool(ctx, &mcp.CallToolParams{Name: "referenzo_whoami"})
	if err != nil {
		t.Fatalf("referenzo_whoami failed: %v", err)
	}
	if res.IsError {
		t.Fatalf("expected non-error whoami result, got %+v", res)
	}

	// 1. Agents endpoint shows connected: true, active_connections: 1.
	agentsResp := doAuthedJSONRequest(t, application, http.MethodGet, "/api/v1/workspaces/"+wsA.ID+"/agents", cookiesA, http.StatusOK)
	var agentsList struct {
		Data []mcpagents.AgentDTO `json:"data"`
	}
	if err := json.Unmarshal(agentsResp, &agentsList); err != nil {
		t.Fatalf("unmarshal agents list: %v", err)
	}
	if len(agentsList.Data) != 1 || !agentsList.Data[0].Connected || agentsList.Data[0].ActiveConnections != 1 {
		t.Fatalf("expected 1 connected agent with 1 active connection, got %+v", agentsList.Data)
	}

	// 2. Workspace isolation: user B cannot read workspace A's agents, activity, summary, or SSE stream.
	for _, path := range []string{
		"/api/v1/workspaces/" + wsA.ID + "/agents",
		"/api/v1/workspaces/" + wsA.ID + "/observatory/summary",
		"/api/v1/workspaces/" + wsA.ID + "/observatory/activity",
		"/api/v1/workspaces/" + wsA.ID + "/observatory/events",
	} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		for _, ck := range cookiesB {
			req.AddCookie(ck)
		}
		resp, err := application.Fiber.Test(req)
		if err != nil {
			t.Fatalf("fiber.Test %s failed: %v", path, err)
		}
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("expected 403 cross-workspace block for %s, got %d", path, resp.StatusCode)
		}
	}

	// 3. Cursor pagination on workspace activity returns referenzo_whoami with stable ordering.
	page1Raw := doAuthedJSONRequest(t, application, http.MethodGet, "/api/v1/workspaces/"+wsA.ID+"/observatory/activity?limit=1", cookiesA, http.StatusOK)
	var page1 struct {
		Data mcpagents.ActivityPageDTO `json:"data"`
	}
	if err := json.Unmarshal(page1Raw, &page1); err != nil {
		t.Fatalf("unmarshal activity page 1: %v", err)
	}
	if len(page1.Data.Items) != 1 || !page1.Data.HasMore || page1.Data.NextCursor == "" {
		t.Fatalf("expected 1 item with has_more=true and next_cursor, got %+v", page1.Data)
	}
	page2Raw := doAuthedJSONRequest(t, application, http.MethodGet, "/api/v1/workspaces/"+wsA.ID+"/observatory/activity?limit=10&cursor="+page1.Data.NextCursor, cookiesA, http.StatusOK)
	var page2 struct {
		Data mcpagents.ActivityPageDTO `json:"data"`
	}
	if err := json.Unmarshal(page2Raw, &page2); err != nil {
		t.Fatalf("unmarshal activity page 2: %v", err)
	}
	for _, item := range page2.Data.Items {
		if item.ID == page1.Data.Items[0].ID {
			t.Fatalf("cursor pagination returned duplicate event %s", item.ID)
		}
	}

	// 4. Last-Event-ID replay returns events chronologically after the anchor event.
	anchorID := uuid.MustParse(page2.Data.Items[len(page2.Data.Items)-1].ID)
	replayed, err := agentSvc.ReplayEventsAfter(ctx, wsAID, anchorID)
	if err != nil {
		t.Fatalf("ReplayEventsAfter failed: %v", err)
	}
	if len(replayed) == 0 {
		t.Fatal("expected at least 1 replayed event after oldest anchor")
	}
	for _, evt := range replayed {
		if evt.EventID == anchorID.String() {
			t.Fatal("replayed events must not include the anchor event itself")
		}
	}

	// 5. Disconnect client -> connected: false, active_connections: 0.
	if err := session.Close(); err != nil {
		t.Fatalf("close session failed: %v", err)
	}
	agentsAfterCloseRaw := doAuthedJSONRequest(t, application, http.MethodGet, "/api/v1/workspaces/"+wsA.ID+"/agents", cookiesA, http.StatusOK)
	var agentsAfterClose struct {
		Data []mcpagents.AgentDTO `json:"data"`
	}
	if err := json.Unmarshal(agentsAfterCloseRaw, &agentsAfterClose); err != nil {
		t.Fatalf("unmarshal agents after close: %v", err)
	}
	if agentsAfterClose.Data[0].Connected || agentsAfterClose.Data[0].ActiveConnections != 0 {
		t.Fatalf("expected agent disconnected after close, got %+v", agentsAfterClose.Data[0])
	}

	// 6. Stale connection reaper closes old idle sessions idempotently and prunes old activity only.
	repo, err := shared.Resolve[*mcpagents.McpAgentRepository](shared.BeanMcpAgentRepository)
	if err != nil {
		t.Fatalf("resolve repo: %v", err)
	}
	staleTime := time.Now().UTC().Add(-2 * time.Hour)
	staleConn := &mcpagents.McpAgentConnection{
		ID:             uuid.New(),
		SessionID:      "stale-" + uuid.NewString(),
		AgentID:        uuid.MustParse(createdA.Agent.ID),
		WorkspaceID:    wsAID,
		OwnerUserID:    ownerAID,
		Transport:      mcpagents.TransportHTTPLoopback,
		Status:         mcpagents.ConnectionStatusInitialized,
		ConnectedAt:    staleTime,
		LastActivityAt: staleTime,
	}
	if err := repo.CreateConnection(ctx, staleConn); err != nil {
		t.Fatalf("create stale connection: %v", err)
	}
	oldEvt := &mcpagents.McpRequestEvent{
		ID:            uuid.New(),
		RequestID:     uuid.NewString(),
		CorrelationID: uuid.NewString(),
		AgentID:       &staleConn.AgentID,
		WorkspaceID:   &wsAID,
		EventType:     "request",
		Method:        "tools/call",
		ToolName:      "old_tool",
		Outcome:       mcpagents.OutcomeSucceeded,
		StartedAt:     time.Now().UTC().Add(-48 * time.Hour),
	}
	if err := repo.RecordRequestEvent(ctx, oldEvt); err != nil {
		t.Fatalf("record old event: %v", err)
	}

	reaped1, pruned1, err := application.Reaper.RunOnce(ctx, time.Now().UTC())
	if err != nil {
		t.Fatalf("reaper run 1 failed: %v", err)
	}
	if reaped1 != 1 || pruned1 != 1 {
		t.Fatalf("expected reaped=1 pruned=1 on first sweep, got reaped=%d pruned=%d", reaped1, pruned1)
	}
	reaped2, pruned2, err := application.Reaper.RunOnce(ctx, time.Now().UTC())
	if err != nil {
		t.Fatalf("reaper run 2 failed: %v", err)
	}
	if reaped2 != 0 || pruned2 != 0 {
		t.Fatalf("expected idempotent second sweep (0,0), got reaped=%d pruned=%d", reaped2, pruned2)
	}

	// 7. Restart persistence: shutdown and re-open against the same SQLite DB file.
	if err := activeApp.Shutdown(ctx); err != nil {
		t.Fatalf("shutdown failed: %v", err)
	}
	activeApp = nil
	restarted, err := New(cfg)
	if err != nil {
		t.Fatalf("restart app.New failed: %v", err)
	}
	activeApp = restarted

	summaryRaw := doAuthedJSONRequest(t, restarted, http.MethodGet, "/api/v1/workspaces/"+wsA.ID+"/observatory/summary", cookiesA, http.StatusOK)
	var summary struct {
		Data mcpagents.ObservatorySummaryDTO `json:"data"`
	}
	if err := json.Unmarshal(summaryRaw, &summary); err != nil {
		t.Fatalf("unmarshal summary after restart: %v", err)
	}
	if summary.Data.TotalRequests24h == 0 {
		t.Fatal("expected historical activity to persist after backend restart")
	}
	if summary.Data.ConnectedAgents != 0 {
		t.Fatalf("expected 0 connected agents after close/reap, got %d", summary.Data.ConnectedAgents)
	}
}

type bearerRoundTripper struct {
	token string
	base  http.RoundTripper
}

func (b bearerRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	cloned := req.Clone(req.Context())
	cloned.Header.Set("Authorization", "Bearer "+b.token)
	return b.base.RoundTrip(cloned)
}

func registerAndLoginTestUser(t *testing.T, application *Application, email, password string) (uuid.UUID, []*http.Cookie) {
	t.Helper()
	regBody, _ := json.Marshal(map[string]any{
		"full_name": "Obs Tester",
		"email":     email,
		"password":  password,
	})
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/register", bytes.NewReader(regBody))
	req.Header.Set("Content-Type", "application/json")
	resp, err := application.Fiber.Test(req)
	if err != nil || resp.StatusCode != http.StatusCreated {
		t.Fatalf("register %s failed: status=%d err=%v", email, resp.StatusCode, err)
	}
	var regParsed struct {
		Data struct {
			UserID string `json:"user_id"`
		} `json:"data"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&regParsed)
	uid := uuid.MustParse(regParsed.Data.UserID)

	idRepo, err := shared.Resolve[identity.IdentityRepositoryInterface](shared.BeanIdentityRepository)
	if err != nil {
		t.Fatalf("resolve identity repo: %v", err)
	}
	if err := idRepo.MarkEmailVerified(context.Background(), uuid.Nil, uid, email, time.Now().UTC()); err != nil {
		t.Fatalf("verify email %s failed: %v", email, err)
	}

	loginBody, _ := json.Marshal(map[string]any{
		"email":    email,
		"password": password,
	})
	lReq := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", bytes.NewReader(loginBody))
	lReq.Header.Set("Content-Type", "application/json")
	lResp, err := application.Fiber.Test(lReq)
	if err != nil || lResp.StatusCode != http.StatusOK {
		t.Fatalf("login %s failed: status=%d err=%v", email, lResp.StatusCode, err)
	}
	return uid, lResp.Cookies()
}

func doAuthedJSONRequest(t *testing.T, application *Application, method, path string, cookies []*http.Cookie, wantStatus int) []byte {
	t.Helper()
	req := httptest.NewRequest(method, path, nil)
	for _, ck := range cookies {
		req.AddCookie(ck)
	}
	resp, err := application.Fiber.Test(req)
	if err != nil {
		t.Fatalf("%s %s failed: %v", method, path, err)
	}
	if resp.StatusCode != wantStatus {
		t.Fatalf("%s %s expected status %d, got %d", method, path, wantStatus, resp.StatusCode)
	}
	var buf bytes.Buffer
	_, _ = buf.ReadFrom(resp.Body)
	return buf.Bytes()
}
