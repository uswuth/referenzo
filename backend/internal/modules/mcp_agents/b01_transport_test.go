package mcpagents

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

type stubAuthService struct {
	McpAgentServiceInterface
	agent  *McpAgent
	scopes []string
}

func (s *stubAuthService) AuthenticateSecret(_ context.Context, _ string) (*McpAgent, []string, error) {
	return s.agent, s.scopes, nil
}

type stubNoopCredRepo struct {
	McpAgentRepositoryInterface
}

func (s *stubNoopCredRepo) MarkCredentialUsed(_ context.Context, _ string, _ time.Time) error {
	return nil
}

func TestIsStreamingMCPPost(t *testing.T) {
	tests := []struct {
		name            string
		body            string
		protocolVersion string
		want            bool
	}{
		{
			name:            "subscriptions listen single request with numeric id",
			body:            `{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{}}`,
			protocolVersion: "2025-11-25",
			want:            true,
		},
		{
			name:            "subscriptions listen single request with string id",
			body:            `{"jsonrpc":"2.0","id":"sub-1","method":"subscriptions/listen","params":{}}`,
			protocolVersion: "2025-11-25",
			want:            true,
		},
		{
			name:            "subscriptions listen notification without id rejected",
			body:            `{"jsonrpc":"2.0","method":"subscriptions/listen","params":{}}`,
			protocolVersion: "2025-11-25",
			want:            false,
		},
		{
			name:            "subscriptions listen with null id rejected",
			body:            `{"jsonrpc":"2.0","id":null,"method":"subscriptions/listen","params":{}}`,
			protocolVersion: "2025-11-25",
			want:            false,
		},
		{
			name:            "subscriptions listen inside batch on older protocol",
			body:            `[{"jsonrpc":"2.0","id":1,"method":"ping"},{"jsonrpc":"2.0","id":2,"method":"subscriptions/listen"}]`,
			protocolVersion: "2025-03-26",
			want:            true,
		},
		{
			name:            "subscriptions listen inside batch rejected on 2025-06-18+",
			body:            `[{"jsonrpc":"2.0","id":1,"method":"ping"},{"jsonrpc":"2.0","id":2,"method":"subscriptions/listen"}]`,
			protocolVersion: "2025-11-25",
			want:            false,
		},
		{
			name:            "ordinary tools call",
			body:            `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"referenzo_whoami"}}`,
			protocolVersion: "2025-11-25",
			want:            false,
		},
		{
			name:            "initialize request",
			body:            `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}`,
			protocolVersion: "2025-11-25",
			want:            false,
		},
		{
			name:            "empty body",
			body:            `   `,
			protocolVersion: "2025-11-25",
			want:            false,
		},
		{
			name:            "malformed json",
			body:            `{not-json`,
			protocolVersion: "2025-11-25",
			want:            false,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := isStreamingMCPPost([]byte(tc.body), tc.protocolVersion)
			if got != tc.want {
				t.Fatalf("isStreamingMCPPost(%q, %q) = %v, want %v", tc.body, tc.protocolVersion, got, tc.want)
			}
		})
	}
}

func TestAuthMiddlewareFailsClosedOnUnsupportedWriteDeadline(t *testing.T) {
	wsID := uuid.New()
	ownerID := uuid.New()
	agentID := uuid.New()
	agent := &McpAgent{
		ID:          agentID,
		WorkspaceID: wsID,
		OwnerUserID: ownerID,
		Status:      AgentStatusActive,
	}
	repo := &stubNoopCredRepo{}
	svc := &stubAuthService{agent: agent, scopes: []string{"context:read"}}
	srv := &McpProtocolServer{
		Service:    svc,
		Repository: repo,
	}

	nextCalled := false
	handler := srv.authMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		nextCalled = true
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodPost, "/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{"notifications":{"toolsListChanged":true}}}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer rfz_mcp_valid_test_secret")
	req.Header.Set("Mcp-Protocol-Version", "2025-11-25")

	// httptest.ResponseRecorder does not implement SetWriteDeadline and returns http.ErrNotSupported.
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if nextCalled {
		t.Fatal("expected downstream handler NOT to be invoked when SetWriteDeadline is unsupported")
	}
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 INTERNAL_ERROR when SetWriteDeadline is unsupported, got %d: %s", rec.Code, rec.Body.String())
	}
}
