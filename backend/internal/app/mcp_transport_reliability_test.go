package app_test

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/modules/auth"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

type trackingEventPublisher struct {
	base   mcpagents.EventPublisher
	active atomic.Int64
}

func (p *trackingEventPublisher) Publish(evt mcpagents.AgentEvent) {
	p.base.Publish(evt)
}

func (p *trackingEventPublisher) Subscribe() (<-chan mcpagents.AgentEvent, func()) {
	ch, unsub := p.base.Subscribe()
	p.active.Add(1)
	var once atomic.Bool
	return ch, func() {
		if once.CompareAndSwap(false, true) {
			p.active.Add(-1)
			unsub()
		}
	}
}

func startFiberTCPTestServer(t *testing.T, writeTimeout time.Duration, heartbeat time.Duration) (
	baseURL string,
	tracker *trackingEventPublisher,
	mcpServer *mcpagents.McpProtocolServer,
	agentSecret string,
	wsID uuid.UUID,
	ownerID uuid.UUID,
	sessionCookies []*http.Cookie,
) {
	t.Helper()
	cfg := config.Config{
		AppName:            "referenzo-b01-test",
		AppVersion:         "0.1.0",
		Env:                "test",
		Host:               "127.0.0.1",
		Port:               "0",
		LogLevel:           "error",
		DBDriver:           "sqlite",
		DatabasePath:       filepath.Join(t.TempDir(), "b01-test.db"),
		CORSOrigins:        []string{"http://localhost:5173"},
		DBMaxOpenConns:     1,
		DBMaxIdleConns:     1,
		JWTSecret:          "test-secret-key-must-be-at-least-32-bytes-long",
		JWTIssuer:          "referenzo",
		JWTAudience:        "referenzo-api",
		AccessTokenTTL:     15 * time.Minute,
		SessionTTL:         24 * time.Hour,
		RefreshTokenTTL:    24 * time.Hour,
		AbsoluteSessionTTL: 90 * 24 * time.Hour,
		CookieSameSite:     "Lax",
	}

	application, err := app.New(cfg)
	if err != nil {
		t.Fatalf("app.New failed: %v", err)
	}
	t.Cleanup(func() { _ = application.Shutdown(context.Background()) })

	ctx := context.Background()
	authSvc, err := shared.Resolve[auth.AuthServiceInterface](shared.BeanAuthService)
	if err != nil {
		t.Fatalf("resolve auth svc: %v", err)
	}
	ownerID, err = authSvc.Register(ctx, auth.RegisterRequest{
		FullName:    "B01 Owner",
		DisplayName: "B01",
		Email:       "b01-owner@referenzo.test",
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

	// Log in via real Fiber /api/v1/auth/login to obtain HttpOnly session cookies.
	loginReq, _ := http.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"email":"b01-owner@referenzo.test","password":"StrongPass#2026!"}`))
	loginReq.Header.Set("Content-Type", "application/json")
	loginResp, err := application.Fiber.Test(loginReq)
	if err != nil {
		t.Fatalf("login request failed: %v", err)
	}
	_ = loginResp.Body.Close()
	if loginResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 login, got %d", loginResp.StatusCode)
	}
	sessionCookies = loginResp.Cookies()

	wsSvc, err := shared.Resolve[workspaces.WorkspaceServiceInterface](shared.BeanWorkspaceService)
	if err != nil {
		t.Fatalf("resolve ws svc: %v", err)
	}
	ws, err := wsSvc.Create(ctx, ownerID, workspaces.CreateWorkspaceRequest{Name: "B01 Workspace"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID = uuid.MustParse(ws.ID)

	mcpSvc, err := shared.Resolve[*mcpagents.McpAgentService](shared.BeanMcpAgentService)
	if err != nil {
		t.Fatalf("resolve mcp svc: %v", err)
	}
	created, err := mcpSvc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "B01 Transport Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}
	agentSecret = created.Secret

	baseMCPServer, err := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)
	if err != nil {
		t.Fatalf("resolve mcpServer: %v", err)
	}
	// Construct a fresh protocol server with the injected StreamKeepAlive BEFORE
	// FiberHandler() triggers initOnce (container.go already initialized baseMCPServer).
	mcpServer = &mcpagents.McpProtocolServer{
		Service:         baseMCPServer.Service,
		Repository:      baseMCPServer.Repository,
		Events:          baseMCPServer.Events,
		Logger:          baseMCPServer.Logger,
		StreamKeepAlive: heartbeat,
	}
	mcpSvc.SetSessionEvictor(mcpServer.EvictSession)

	baseEvents, err := shared.Resolve[mcpagents.EventPublisher](shared.BeanMcpEventPublisher)
	if err != nil {
		t.Fatalf("resolve events: %v", err)
	}
	tracker = &trackingEventPublisher{base: baseEvents}

	mcpCtrl, err := shared.Resolve[*mcpagents.McpAgentController](shared.BeanMcpAgentController)
	if err != nil {
		t.Fatalf("resolve mcpCtrl: %v", err)
	}
	ctrlCopy := &mcpagents.McpAgentController{
		Service:   mcpCtrl.Service,
		Events:    tracker,
		Validator: mcpCtrl.Validator,
	}
	shutdownCtx, shutdownCancel := context.WithCancel(context.Background())
	ctrlCopy.SetShutdownContext(shutdownCtx)
	ctrlCopy.SetSSEHeartbeatInterval(heartbeat)
	t.Cleanup(shutdownCancel)

	jwtMgr, err := shared.Resolve[*shared.JWTManager](shared.BeanJWTManager)
	if err != nil {
		t.Fatalf("resolve jwtMgr: %v", err)
	}
	sessionSvc, err := shared.Resolve[*sessions.SessionService](shared.BeanSessionService)
	if err != nil {
		t.Fatalf("resolve sessionSvc: %v", err)
	}
	authMW := middleware.RequireAuth(jwtMgr, sessionSvc)

	// Build a real Fiber app with short WriteTimeout matching container.go's configuration shape.
	fiberApp := fiber.New(fiber.Config{
		ReadTimeout:  2 * time.Second,
		WriteTimeout: writeTimeout,
		IdleTimeout:  5 * time.Second,
	})
	fiberApp.All("/mcp", mcpServer.FiberHandler())
	fiberApp.Get("/api/v1/workspaces/:workspaceId/observatory/events", authMW, ctrlCopy.StreamObservatoryEvents)
	fiberApp.Get("/slow-ordinary", func(c fiber.Ctx) error {
		c.RequestCtx().SetBodyStreamWriter(func(w *bufio.Writer) {
			_, _ = fmt.Fprint(w, "chunk1\n")
			_ = w.Flush()
			time.Sleep(writeTimeout * 3)
			_, _ = fmt.Fprint(w, "chunk2\n")
			_ = w.Flush()
		})
		return nil
	})

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		_ = fiberApp.Listener(ln, fiber.ListenConfig{DisableStartupMessage: true})
	}()
	t.Cleanup(func() {
		shutdownCancel()
		_ = fiberApp.ShutdownWithTimeout(2 * time.Second)
		<-done
	})

	return "http://" + ln.Addr().String(), tracker, mcpServer, agentSecret, wsID, ownerID, sessionCookies
}

func TestB01ObservatorySSESurvivesWriteTimeoutHeartbeatsAndReleasesOnDisconnect(t *testing.T) {
	writeTimeout := 250 * time.Millisecond
	heartbeat := 60 * time.Millisecond
	baseURL, tracker, _, _, wsID, _, cookies := startFiberTCPTestServer(t, writeTimeout, heartbeat)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/api/v1/workspaces/"+wsID.String()+"/observatory/events", nil)
	if err != nil {
		t.Fatalf("build request: %v", err)
	}
	for _, ck := range cookies {
		req.AddCookie(ck)
	}

	client := &http.Client{Timeout: 0}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("SSE request failed: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("expected 200 SSE response, got %d: %s", resp.StatusCode, string(body))
	}
	if ct := resp.Header.Get("Content-Type"); !strings.Contains(ct, "text/event-stream") {
		t.Fatalf("expected text/event-stream content type, got %q", ct)
	}

	lines := make(chan string, 64)
	readErr := make(chan error, 1)
	go func() {
		scanner := bufio.NewScanner(resp.Body)
		for scanner.Scan() {
			lines <- scanner.Text()
		}
		readErr <- scanner.Err()
	}()

	// Wait for initial connected event and at least one heartbeat past the WriteTimeout boundary.
	deadline := time.After(2 * time.Second)
	sawConnected := false
	heartbeats := 0
	for !sawConnected || heartbeats < 5 {
		select {
		case line := <-lines:
			if strings.HasPrefix(line, "event: connected") {
				sawConnected = true
			}
			if line == ": heartbeat" {
				heartbeats++
			}
		case err := <-readErr:
			t.Fatalf("SSE stream ended prematurely (heartbeats=%d): %v", heartbeats, err)
		case <-deadline:
			t.Fatalf("timed out waiting for heartbeats past WriteTimeout (connected=%v heartbeats=%d)", sawConnected, heartbeats)
		}
	}

	// Publish a live event strictly AFTER WriteTimeout has elapsed (5 * 60ms >= 300ms > 250ms).
	evtID := uuid.NewString()
	tracker.Publish(mcpagents.AgentEvent{
		EventID:     evtID,
		Type:        "tool.completed",
		WorkspaceID: wsID.String(),
		Timestamp:   time.Now().UTC(),
	})

	sawLiveEvent := false
	eventDeadline := time.After(2 * time.Second)
	for !sawLiveEvent {
		select {
		case line := <-lines:
			if strings.Contains(line, evtID) {
				sawLiveEvent = true
			}
		case err := <-readErr:
			t.Fatalf("SSE stream closed before live post-timeout event: %v", err)
		case <-eventDeadline:
			t.Fatal("timed out waiting for live event after WriteTimeout boundary")
		}
	}

	// Client-initiated disconnect must unsubscribe and release resources promptly.
	cancel()
	_ = resp.Body.Close()
	cleanupDeadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(cleanupDeadline) {
		if tracker.active.Load() == 0 {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatalf("expected SSE subscriber to be unsubscribed after disconnect, active=%d", tracker.active.Load())
}

func TestB01OrdinaryHTTPRouteKeepsWriteTimeout(t *testing.T) {
	writeTimeout := 200 * time.Millisecond
	baseURL, _, _, _, _, _, _ := startFiberTCPTestServer(t, writeTimeout, 60*time.Millisecond)

	start := time.Now()
	resp, err := http.Get(baseURL + "/slow-ordinary")
	if err != nil {
		// Timeout before headers is also acceptable enforcement.
		return
	}
	defer func() { _ = resp.Body.Close() }()
	body, readErr := io.ReadAll(resp.Body)
	elapsed := time.Since(start)

	if strings.Contains(string(body), "chunk2") {
		t.Fatalf("expected ordinary HTTP route to be cut off by WriteTimeout (%v), but received full body in %v: %q", writeTimeout, elapsed, string(body))
	}
	if readErr == nil && elapsed >= writeTimeout*3 {
		t.Fatalf("expected ordinary HTTP route to fail with WriteTimeout before %v, elapsed=%v", writeTimeout*3, elapsed)
	}
}

func TestB01MCPStreamingPostAndSessionReconnectOverFiberTCP(t *testing.T) {
	writeTimeout := 250 * time.Millisecond
	heartbeat := 60 * time.Millisecond
	baseURL, _, _, secret, _, _, _ := startFiberTCPTestServer(t, writeTimeout, heartbeat)

	// Use DisableKeepAlives so reconnection truly opens a fresh TCP socket.
	httpClient := &http.Client{
		Transport: &http.Transport{DisableKeepAlives: true},
	}

	// 1. Initialize MCP session over real Fiber TCP listener.
	initBody := `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"b01-tcp","version":"1.0.0"}}}`
	initReq, _ := http.NewRequest(http.MethodPost, baseURL+"/mcp", strings.NewReader(initBody))
	initReq.Header.Set("Content-Type", "application/json")
	initReq.Header.Set("Accept", "application/json, text/event-stream")
	initReq.Header.Set("Authorization", "Bearer "+secret)

	initResp, err := httpClient.Do(initReq)
	if err != nil {
		t.Fatalf("initialize request failed: %v", err)
	}
	_, _ = io.ReadAll(initResp.Body)
	_ = initResp.Body.Close()
	if initResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 initialize, got %d", initResp.StatusCode)
	}
	sessionID := strings.TrimSpace(initResp.Header.Get("Mcp-Session-Id"))
	if sessionID == "" {
		t.Fatal("expected non-empty Mcp-Session-Id header")
	}

	// 2. Wait strictly past WriteTimeout, then reconnect on a fresh TCP connection with the same session ID.
	time.Sleep(writeTimeout + 100*time.Millisecond)

	callBody := `{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"referenzo_whoami","arguments":{}}}`
	callReq, _ := http.NewRequest(http.MethodPost, baseURL+"/mcp", strings.NewReader(callBody))
	callReq.Header.Set("Content-Type", "application/json")
	callReq.Header.Set("Accept", "application/json, text/event-stream")
	callReq.Header.Set("Authorization", "Bearer "+secret)
	callReq.Header.Set("Mcp-Session-Id", sessionID)

	callResp, err := httpClient.Do(callReq)
	if err != nil {
		t.Fatalf("reconnected tools/call failed: %v", err)
	}
	rawCall, _ := io.ReadAll(callResp.Body)
	_ = callResp.Body.Close()
	if callResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 tools/call after reconnect, got %d: %s", callResp.StatusCode, string(rawCall))
	}
	var rpcResp struct {
		Result struct {
			Content []struct {
				Text string `json:"text"`
			} `json:"content"`
		} `json:"result"`
		Error any `json:"error"`
	}
	if err := json.Unmarshal(rawCall, &rpcResp); err != nil {
		t.Fatalf("unmarshal tools/call response: %v (raw=%s)", err, string(rawCall))
	}
	if rpcResp.Error != nil || len(rpcResp.Result.Content) == 0 || !strings.Contains(rpcResp.Result.Content[0].Text, sessionID) {
		t.Fatalf("unexpected tools/call response after reconnect: %s", string(rawCall))
	}

	// 3. Clean disconnect via DELETE /mcp.
	delReq, _ := http.NewRequest(http.MethodDelete, baseURL+"/mcp", nil)
	delReq.Header.Set("Authorization", "Bearer "+secret)
	delReq.Header.Set("Mcp-Session-Id", sessionID)
	delResp, err := httpClient.Do(delReq)
	if err != nil {
		t.Fatalf("DELETE /mcp failed: %v", err)
	}
	_ = delResp.Body.Close()
	if delResp.StatusCode != http.StatusOK && delResp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 200/204 DELETE /mcp, got %d", delResp.StatusCode)
	}
}

func TestB01MCPSubscriptionsListenSSESurvivesWriteTimeoutAndDisconnectsCleanly(t *testing.T) {
	writeTimeout := 250 * time.Millisecond
	keepAlive := 60 * time.Millisecond
	baseURL, _, _, secret, _, _, _ := startFiberTCPTestServer(t, writeTimeout, keepAlive)

	httpClient := &http.Client{
		Transport: &http.Transport{DisableKeepAlives: true},
	}

	// 1. Initialize authenticated MCP session over real Fiber TCP listener.
	initBody := `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"b01-listen-sse","version":"1.0.0"}}}`
	initReq, _ := http.NewRequest(http.MethodPost, baseURL+"/mcp", strings.NewReader(initBody))
	initReq.Header.Set("Content-Type", "application/json")
	initReq.Header.Set("Accept", "application/json, text/event-stream")
	initReq.Header.Set("Authorization", "Bearer "+secret)

	initResp, err := httpClient.Do(initReq)
	if err != nil {
		t.Fatalf("initialize request failed: %v", err)
	}
	_, _ = io.ReadAll(initResp.Body)
	_ = initResp.Body.Close()
	if initResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 initialize, got %d", initResp.StatusCode)
	}
	sessionID := strings.TrimSpace(initResp.Header.Get("Mcp-Session-Id"))
	if sessionID == "" {
		t.Fatal("expected non-empty Mcp-Session-Id header")
	}

	// Send notifications/initialized per MCP handshake before opening subscriptions/listen.
	notifReq, _ := http.NewRequest(http.MethodPost, baseURL+"/mcp", strings.NewReader(`{"jsonrpc":"2.0","method":"notifications/initialized"}`))
	notifReq.Header.Set("Content-Type", "application/json")
	notifReq.Header.Set("Accept", "application/json, text/event-stream")
	notifReq.Header.Set("Authorization", "Bearer "+secret)
	notifReq.Header.Set("Mcp-Session-Id", sessionID)
	notifReq.Header.Set("Mcp-Protocol-Version", "2025-11-25")
	notifResp, err := httpClient.Do(notifReq)
	if err != nil {
		t.Fatalf("initialized notification failed: %v", err)
	}
	_ = notifResp.Body.Close()

	// 2. Open actual subscriptions/listen SSE stream over real Fiber TCP listener.
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	listenBody := `{"jsonrpc":"2.0","id":2,"method":"subscriptions/listen","params":{"notifications":{"toolsListChanged":true}}}`
	listenReq, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/mcp", strings.NewReader(listenBody))
	if err != nil {
		t.Fatalf("build subscriptions/listen request: %v", err)
	}
	listenReq.Header.Set("Content-Type", "application/json")
	listenReq.Header.Set("Accept", "application/json, text/event-stream")
	listenReq.Header.Set("Authorization", "Bearer "+secret)
	listenReq.Header.Set("Mcp-Session-Id", sessionID)
	listenReq.Header.Set("Mcp-Protocol-Version", "2025-11-25")

	streamClient := &http.Client{Timeout: 0}
	start := time.Now()
	listenResp, err := streamClient.Do(listenReq)
	if err != nil {
		t.Fatalf("subscriptions/listen request failed: %v", err)
	}
	defer func() { _ = listenResp.Body.Close() }()

	if listenResp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(listenResp.Body)
		t.Fatalf("expected 200 SSE response for subscriptions/listen, got %d: %s", listenResp.StatusCode, string(body))
	}
	if ct := listenResp.Header.Get("Content-Type"); !strings.Contains(ct, "text/event-stream") {
		t.Fatalf("expected text/event-stream content type, got %q", ct)
	}

	// 3. Read SSE frames and verify keepalive comments continue arriving strictly past WriteTimeout.
	lines := make(chan string, 64)
	readErr := make(chan error, 1)
	go func() {
		scanner := bufio.NewScanner(listenResp.Body)
		for scanner.Scan() {
			lines <- scanner.Text()
		}
		readErr <- scanner.Err()
	}()

	keepAlives := 0
	deadline := time.After(2 * time.Second)
	for time.Since(start) < writeTimeout+150*time.Millisecond || keepAlives < 3 {
		select {
		case line := <-lines:
			if strings.HasPrefix(line, ":") {
				keepAlives++
			}
		case err := <-readErr:
			t.Fatalf("subscriptions/listen SSE stream closed prematurely after %v (keepAlives=%d): %v", time.Since(start), keepAlives, err)
		case <-deadline:
			t.Fatalf("timed out waiting for keepalives past WriteTimeout (elapsed=%v keepAlives=%d)", time.Since(start), keepAlives)
		}
	}

	// 4. Client disconnect terminates the stream cleanly.
	cancel()
	_ = listenResp.Body.Close()

	// 5. Session remains usable after the streaming POST closes.
	callBody := `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"referenzo_whoami","arguments":{}}}`
	callReq, _ := http.NewRequest(http.MethodPost, baseURL+"/mcp", strings.NewReader(callBody))
	callReq.Header.Set("Content-Type", "application/json")
	callReq.Header.Set("Accept", "application/json, text/event-stream")
	callReq.Header.Set("Authorization", "Bearer "+secret)
	callReq.Header.Set("Mcp-Session-Id", sessionID)
	callReq.Header.Set("Mcp-Protocol-Version", "2025-11-25")

	callResp, err := httpClient.Do(callReq)
	if err != nil {
		t.Fatalf("tools/call after subscriptions/listen disconnect failed: %v", err)
	}
	rawCall, _ := io.ReadAll(callResp.Body)
	_ = callResp.Body.Close()
	if callResp.StatusCode != http.StatusOK || !strings.Contains(string(rawCall), sessionID) {
		t.Fatalf("expected usable session after stream disconnect, status=%d body=%s", callResp.StatusCode, string(rawCall))
	}

	// 6. Clean disconnect via DELETE /mcp.
	delReq, _ := http.NewRequest(http.MethodDelete, baseURL+"/mcp", nil)
	delReq.Header.Set("Authorization", "Bearer "+secret)
	delReq.Header.Set("Mcp-Session-Id", sessionID)
	delResp, err := httpClient.Do(delReq)
	if err != nil {
		t.Fatalf("DELETE /mcp failed: %v", err)
	}
	_ = delResp.Body.Close()
	if delResp.StatusCode != http.StatusOK && delResp.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 200/204 DELETE /mcp, got %d", delResp.StatusCode)
	}
}
