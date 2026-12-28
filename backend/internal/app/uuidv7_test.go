package app_test

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/modules/auth"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/desktopauth"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

func assertUUIDVersion(t *testing.T, label string, id uuid.UUID, wantVersion uuid.Version) {
	t.Helper()
	if id == uuid.Nil {
		t.Fatalf("%s: expected non-nil UUID", label)
	}
	if id.Version() != wantVersion {
		t.Fatalf("%s: expected UUID version %d, got %d (%s)", label, wantVersion, id.Version(), id.String())
	}
	if id.Variant() != uuid.RFC4122 {
		t.Fatalf("%s: expected RFC4122 variant, got %s (%s)", label, id.Variant(), id.String())
	}
}

func TestUUIDv7PersistentIDsAndUUIDv4SecurityBoundaries(t *testing.T) {
	cfg := config.Config{
		AppName:            "referenzo-uuidv7-test",
		AppVersion:         "0.1.0",
		Env:                "test",
		Host:               "127.0.0.1",
		Port:               "0",
		LogLevel:           "error",
		DBDriver:           "sqlite",
		DatabasePath:       filepath.Join(t.TempDir(), "uuidv7.db"),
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

	// 1. User (UUIDv7)
	authSvc, err := shared.Resolve[auth.AuthServiceInterface](shared.BeanAuthService)
	if err != nil {
		t.Fatalf("resolve auth svc: %v", err)
	}
	userID, err := authSvc.Register(ctx, auth.RegisterRequest{
		FullName:    "UUIDv7 Owner",
		DisplayName: "Owner",
		Email:       "uuidv7-owner@referenzo.test",
		Password:    "StrongPass#2026!",
	}, "127.0.0.1", "go-test")
	if err != nil {
		t.Fatalf("register user: %v", err)
	}
	assertUUIDVersion(t, "User.ID", userID, 7)

	if err := application.DB.Exec("UPDATE user_emails SET verified = ?, verified_at = ? WHERE user_id = ?", true, time.Now().UTC(), userID.String()).Error; err != nil {
		t.Fatalf("verify email: %v", err)
	}
	if err := application.DB.Exec("UPDATE users SET status = ? WHERE id = ?", "active", userID.String()).Error; err != nil {
		t.Fatalf("activate user: %v", err)
	}

	// 2. Session (ID = UUIDv7, FamilyID = UUIDv4 security boundary) + AuthenticationEvent (UUIDv7)
	sessionSvc, err := shared.Resolve[*sessions.SessionService](shared.BeanSessionService)
	if err != nil {
		t.Fatalf("resolve session svc: %v", err)
	}
	issued, err := sessionSvc.Issue(ctx, userID, "127.0.0.1", "go-test")
	if err != nil {
		t.Fatalf("issue session: %v", err)
	}
	assertUUIDVersion(t, "Session.ID", issued.Session.ID, 7)
	var rt sessions.RefreshToken
	if err := application.DB.Where("session_id = ?", issued.Session.ID.String()).First(&rt).Error; err != nil {
		t.Fatalf("query refresh token: %v", err)
	}
	assertUUIDVersion(t, "RefreshToken.ID", rt.ID, 7)
	assertUUIDVersion(t, "RefreshToken.FamilyID (security boundary)", rt.FamilyID, 4)

	sessionSvc.Audit(ctx, userID.String(), issued.Session.ID.String(), "test_event", "succeeded", "127.0.0.1", "go-test", "")
	var authEvt sessions.AuthenticationEvent
	if err := application.DB.Order("created_at desc").First(&authEvt).Error; err != nil {
		t.Fatalf("query auth event: %v", err)
	}
	assertUUIDVersion(t, "AuthenticationEvent.ID", authEvt.ID, 7)

	// 3. DesktopAuthTransaction (ID = UUIDv4 OAuth transaction identifier)
	desktopSvc, err := shared.Resolve[*desktopauth.DesktopAuthService](shared.BeanDesktopAuthService)
	if err != nil {
		t.Fatalf("resolve desktopauth svc: %v", err)
	}
	txDTO, err := desktopSvc.Authorize(ctx, desktopauth.AuthorizeRequest{
		ClientID:            "referenzo-desktop",
		RedirectURI:         "http://127.0.0.1:49152/oauth/callback",
		CodeChallenge:       "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
		CodeChallengeMethod: "S256",
		State:               "opaque-state-value-1234567890abcdef",
	})
	if err != nil {
		t.Fatalf("authorize desktopauth tx: %v", err)
	}
	txID, err := uuid.Parse(txDTO.TransactionID)
	if err != nil {
		t.Fatalf("parse transaction id: %v", err)
	}
	assertUUIDVersion(t, "DesktopAuthTransaction.ID (OAuth boundary)", txID, 4)

	// 4. Workspace (UUIDv7)
	wsSvc, err := shared.Resolve[workspaces.WorkspaceServiceInterface](shared.BeanWorkspaceService)
	if err != nil {
		t.Fatalf("resolve workspace svc: %v", err)
	}
	ws, err := wsSvc.Create(ctx, userID, workspaces.CreateWorkspaceRequest{Name: "UUIDv7 Workspace"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID := uuid.MustParse(ws.ID)
	assertUUIDVersion(t, "Workspace.ID", wsID, 7)

	// 5. ContextSpace & ContextGraph (UUIDv7)
	spaceSvc, err := shared.Resolve[*spaces.Service](shared.BeanContextSpaceService)
	if err != nil {
		t.Fatalf("resolve spaces svc: %v", err)
	}
	actor, err := spaceSvc.ResolveHumanActor(ctx, wsID, userID)
	if err != nil {
		t.Fatalf("resolve actor: %v", err)
	}
	space, err := spaceSvc.Create(ctx, wsID, actor, spaces.CreateRequest{Name: "UUIDv7 Space"})
	if err != nil {
		t.Fatalf("create space: %v", err)
	}
	spaceID := uuid.MustParse(space.ID)
	assertUUIDVersion(t, "ContextSpace.ID", spaceID, 7)
	var graph spaces.ContextGraph
	if err := application.DB.Where("context_space_id = ?", spaceID.String()).First(&graph).Error; err != nil {
		t.Fatalf("query graph: %v", err)
	}
	assertUUIDVersion(t, "ContextGraph.ID", graph.ID, 7)

	// 6. ContextNode (UUIDv7)
	nodeSvc, err := shared.Resolve[*nodes.Service](shared.BeanContextNodeService)
	if err != nil {
		t.Fatalf("resolve nodes svc: %v", err)
	}
	node, err := nodeSvc.CreateRoot(ctx, wsID, spaceID, graph.ID, actor, nodes.CreateRequest{
		Name:     "UUIDv7 Node",
		NodeType: "requirement",
	})
	if err != nil {
		t.Fatalf("create node: %v", err)
	}
	assertUUIDVersion(t, "ContextNode.ID", uuid.MustParse(node.ID), 7)

	// 7. McpAgent (UUIDv7)
	mcpSvc, err := shared.Resolve[mcpagents.McpAgentServiceInterface](shared.BeanMcpAgentService)
	if err != nil {
		t.Fatalf("resolve mcp svc: %v", err)
	}
	agent, err := mcpSvc.Register(ctx, wsID, userID, mcpagents.CreateAgentRequest{
		Name:      "UUIDv7 Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register mcp agent: %v", err)
	}
	assertUUIDVersion(t, "McpAgent.ID", uuid.MustParse(agent.Agent.ID), 7)
}
