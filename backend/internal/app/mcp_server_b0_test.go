package app_test

import (
	"context"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	mcpagents "referenzo/backend/internal/modules/mcp_agents"
)

func TestMCPB0AnonymousRateLimitAndNoDBPersistence(t *testing.T) {
	application, ts, _, _, svc, _, ownerID, wsID := newMCPTestApp(t)
	ctx := context.Background()

	agent, err := svc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Rate Limit Valid Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}

	var beforeCount int64
	if err := application.DB.Model(&mcpagents.McpRequestEvent{}).Count(&beforeCount).Error; err != nil {
		t.Fatalf("count before: %v", err)
	}

	// Flood with >30 missing/invalid authentication attempts from the same IP.
	saw401 := 0
	saw429 := 0
	for i := 0; i < 40; i++ {
		req, _ := http.NewRequest(http.MethodPost, ts.URL, strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"initialize"}`))
		req.Header.Set("Content-Type", "application/json")
		if i%2 == 0 {
			req.Header.Set("Authorization", "Bearer rfz_mcp_invalid_token")
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("flood request %d failed: %v", i, err)
		}
		_ = resp.Body.Close()
		switch resp.StatusCode {
		case http.StatusUnauthorized:
			saw401++
		case http.StatusTooManyRequests:
			saw429++
			if resp.Header.Get("Retry-After") == "" {
				t.Fatalf("expected Retry-After header on 429 response")
			}
		default:
			t.Fatalf("unexpected status %d on anonymous request %d", resp.StatusCode, i)
		}
	}
	if saw401 != 30 || saw429 != 10 {
		t.Fatalf("expected 30x 401 and 10x 429, got 401=%d 429=%d", saw401, saw429)
	}

	var afterFloodCount int64
	if err := application.DB.Model(&mcpagents.McpRequestEvent{}).Count(&afterFloodCount).Error; err != nil {
		t.Fatalf("count after flood: %v", err)
	}
	if afterFloodCount != beforeCount {
		t.Fatalf("anonymous/invalid auth failures must not persist DB rows: before=%d after=%d", beforeCount, afterFloodCount)
	}

	// Valid authenticated requests from the same IP must NOT be blocked by the anonymous limiter.
	sess, _ := connectMCPClient(t, ts.URL, agent.Secret, "valid-client", "1.0.0")
	defer func() { _ = sess.Close() }()
	res, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: "referenzo_whoami"})
	if err != nil || res == nil || res.IsError {
		t.Fatalf("expected valid authenticated call to succeed despite anonymous limiter exhaustion, got res=%v err=%v", res, err)
	}
}

func TestMCPB0RevocationConcurrentCallsAndReconnectDenied(t *testing.T) {
	_, ts, _, repo, svc, _, ownerID, wsID := newMCPTestApp(t)
	ctx := context.Background()

	agent, err := svc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Concurrent Revoke Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}
	agentID := uuid.MustParse(agent.Agent.ID)

	sess, _ := connectMCPClient(t, ts.URL, agent.Secret, "concurrent-client", "1.0.0")
	defer func() { _ = sess.Close() }()

	var revokeDone atomic.Bool
	var wg sync.WaitGroup
	// Spawn concurrent tool calls racing with revocation.
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := 0; j < 5; j++ {
				if revokeDone.Load() {
					return
				}
				_, _ = sess.CallTool(ctx, &mcp.CallToolParams{Name: "referenzo_whoami"})
			}
		}()
	}

	if err := svc.Revoke(ctx, wsID, agentID, ownerID); err != nil {
		t.Fatalf("revoke agent: %v", err)
	}
	revokeDone.Store(true)
	wg.Wait()

	// Active connections must be closed immediately by revocation.
	active, err := repo.CountActiveConnections(ctx, agentID)
	if err != nil || active != 0 {
		t.Fatalf("expected 0 active connections after revoke, got %d err=%v", active, err)
	}

	// Post-revocation tool calls on the existing session must fail.
	res, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: "referenzo_whoami"})
	if err == nil && (res == nil || !res.IsError) {
		t.Fatal("expected tool call on revoked session to fail")
	}

	// Reconnection with the revoked credential must fail with 401.
	req, _ := http.NewRequest(http.MethodPost, ts.URL, strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"initialize"}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+agent.Secret)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("reconnect request failed: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 on reconnect with revoked credential, got %d", resp.StatusCode)
	}
}
