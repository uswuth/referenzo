package mcpagents

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/platform/testdb"
	secauthz "referenzo/backend/internal/security/authorization"
	"referenzo/backend/internal/shared"
)

type stubIdentityRepo struct {
	identity.IdentityRepositoryInterface
	mu    sync.Mutex
	users map[uuid.UUID]*identity.User
	err   error
}

func (s *stubIdentityRepo) FindUserByID(_ context.Context, id uuid.UUID) (*identity.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err != nil {
		return nil, s.err
	}
	u, ok := s.users[id]
	if !ok {
		return nil, identity.ErrUserNotFound
	}
	copyU := *u
	return &copyU, nil
}

func newB0UnitFixture(t *testing.T) (*McpAgentService, *McpAgentRepository, *stubIdentityRepo, uuid.UUID, uuid.UUID) {
	t.Helper()
	db := testdb.Open(t,
		&McpAgent{},
		&McpAgentProfile{},
		&McpCredential{},
		&McpPermission{},
		&McpConnectionEvent{},
		&McpAgentConnection{},
		&McpRequestEvent{},
	)
	wsID := uuid.New()
	ownerID := uuid.New()
	t.Cleanup(func() {
		agentIDs := db.Model(&McpAgent{}).Select("id").Where("workspace_id = ?", wsID)
		db.Where("workspace_id = ?", wsID).Delete(&McpRequestEvent{})
		db.Where("workspace_id = ?", wsID).Delete(&McpAgentConnection{})
		db.Where("workspace_id = ?", wsID).Delete(&McpConnectionEvent{})
		db.Where("agent_id IN (?)", agentIDs).Delete(&McpPermission{})
		db.Where("agent_id IN (?)", agentIDs).Delete(&McpCredential{})
		db.Where("agent_id IN (?)", agentIDs).Delete(&McpAgentProfile{})
		db.Where("workspace_id = ?", wsID).Delete(&McpAgent{})
	})

	repo := &McpAgentRepository{DB: db}
	users := &stubIdentityRepo{users: make(map[uuid.UUID]*identity.User)}
	svc := &McpAgentService{
		Repository: repo,
		Users:      users,
		Workspaces: &stubAllowWorkspaceService{},
		Authz:      secauthz.NewService(),
	}
	return svc, repo, users, wsID, ownerID
}

func TestAuthenticateSecretOwnerStatusEnforcement(t *testing.T) {
	ctx := context.Background()
	svc, _, users, wsID, ownerID := newB0UnitFixture(t)
	now := time.Now().UTC()

	users.users[ownerID] = &identity.User{
		ID:        ownerID,
		Status:    identity.StatusActive,
		CreatedAt: now,
		UpdatedAt: now,
	}

	created, err := svc.Register(ctx, wsID, ownerID, CreateAgentRequest{
		Name:      "Owner Check Agent",
		Transport: TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}

	// 1. Active owner authenticates successfully.
	agent, scopes, err := svc.AuthenticateSecret(ctx, created.Secret)
	if err != nil {
		t.Fatalf("expected active owner to authenticate, got %v", err)
	}
	if agent.ID.String() != created.Agent.ID || len(scopes) != 1 || scopes[0] != "context:read" {
		t.Fatalf("unexpected auth result: agent=%s scopes=%v", agent.ID, scopes)
	}

	// 2. Suspended owner is rejected.
	users.users[ownerID].Status = identity.StatusSuspended
	if _, _, err := svc.AuthenticateSecret(ctx, created.Secret); err == nil {
		t.Fatal("expected suspended owner to be rejected")
	}

	// 3. Soft-deleted owner (DeletedAt set even if status active) is rejected.
	deletedAt := now
	users.users[ownerID].Status = identity.StatusActive
	users.users[ownerID].DeletedAt = &deletedAt
	if _, _, err := svc.AuthenticateSecret(ctx, created.Secret); err == nil {
		t.Fatal("expected soft-deleted owner to be rejected")
	}

	// 4. StatusDeleted owner is rejected.
	users.users[ownerID].Status = identity.StatusDeleted
	users.users[ownerID].DeletedAt = nil
	if _, _, err := svc.AuthenticateSecret(ctx, created.Secret); err == nil {
		t.Fatal("expected deleted-status owner to be rejected")
	}

	// 5. Unavailable/missing owner is rejected.
	delete(users.users, ownerID)
	if _, _, err := svc.AuthenticateSecret(ctx, created.Secret); err == nil {
		t.Fatal("expected missing owner to be rejected")
	}

	// 6. Database failure during owner lookup fails closed.
	users.users[ownerID] = &identity.User{ID: ownerID, Status: identity.StatusActive}
	users.err = errors.New("simulated db outage")
	if _, _, err := svc.AuthenticateSecret(ctx, created.Secret); err == nil {
		t.Fatal("expected owner lookup DB error to fail closed")
	}
	users.err = nil

	// 7. Nil Users repository fails closed.
	svc.Users = nil
	if _, _, err := svc.AuthenticateSecret(ctx, created.Secret); err == nil {
		t.Fatal("expected nil Users repository to fail closed")
	}
}

func TestUpdatePermissionsRejectsRevokedAgent(t *testing.T) {
	ctx := context.Background()
	svc, repo, users, wsID, ownerID := newB0UnitFixture(t)
	now := time.Now().UTC()
	users.users[ownerID] = &identity.User{ID: ownerID, Status: identity.StatusActive, CreatedAt: now, UpdatedAt: now}

	created, err := svc.Register(ctx, wsID, ownerID, CreateAgentRequest{
		Name:      "Revoke Perm Agent",
		Transport: TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}
	agentID := uuid.MustParse(created.Agent.ID)

	if err := svc.Revoke(ctx, wsID, agentID, ownerID); err != nil {
		t.Fatalf("revoke agent: %v", err)
	}

	_, err = svc.UpdatePermissions(ctx, wsID, agentID, ownerID, []string{"context:read", "nodes:inspect"})
	if err == nil {
		t.Fatal("expected UpdatePermissions to reject revoked agent")
	}
	var appErr *shared.AppError
	if !errors.As(err, &appErr) || appErr.HTTPStatus != 400 {
		t.Fatalf("expected 400 AppError, got %v", err)
	}

	// Verify existing permissions were not replaced.
	perms, err := repo.ListPermissions(ctx, agentID)
	if err != nil {
		t.Fatalf("list permissions: %v", err)
	}
	if len(perms) != 1 || perms[0].Scope != "context:read" {
		t.Fatalf("expected original scopes preserved, got %+v", perms)
	}
}

func TestRevokeClosesActiveConnectionsAndEvictsSessions(t *testing.T) {
	ctx := context.Background()
	svc, repo, users, wsID, ownerID := newB0UnitFixture(t)
	now := time.Now().UTC()
	users.users[ownerID] = &identity.User{ID: ownerID, Status: identity.StatusActive, CreatedAt: now, UpdatedAt: now}

	bus := &InMemoryEventBus{}
	svc.Events = bus
	evtCh, unsub := bus.Subscribe()
	defer unsub()

	created, err := svc.Register(ctx, wsID, ownerID, CreateAgentRequest{
		Name:      "Evict On Revoke Agent",
		Transport: TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}
	agentID := uuid.MustParse(created.Agent.ID)

	conn1 := &McpAgentConnection{
		ID:             uuid.New(),
		SessionID:      "sess-revoke-1",
		AgentID:        agentID,
		WorkspaceID:    wsID,
		OwnerUserID:    ownerID,
		Transport:      TransportHTTPLoopback,
		Status:         ConnectionStatusInitialized,
		ConnectedAt:    now,
		LastActivityAt: now,
	}
	conn2 := &McpAgentConnection{
		ID:             uuid.New(),
		SessionID:      "sess-revoke-2",
		AgentID:        agentID,
		WorkspaceID:    wsID,
		OwnerUserID:    ownerID,
		Transport:      TransportHTTPLoopback,
		Status:         ConnectionStatusConnecting,
		ConnectedAt:    now,
		LastActivityAt: now,
	}
	if err := repo.CreateConnection(ctx, conn1); err != nil {
		t.Fatalf("create conn1: %v", err)
	}
	if err := repo.CreateConnection(ctx, conn2); err != nil {
		t.Fatalf("create conn2: %v", err)
	}

	evicted := make(map[string]uuid.UUID)
	svc.SetSessionEvictor(func(sessionID string, connectionID uuid.UUID) {
		evicted[sessionID] = connectionID
	})

	if err := svc.Revoke(ctx, wsID, agentID, ownerID); err != nil {
		t.Fatalf("revoke agent: %v", err)
	}

	active, err := repo.CountActiveConnections(ctx, agentID)
	if err != nil || active != 0 {
		t.Fatalf("expected 0 active connections after revoke, got %d err=%v", active, err)
	}
	if evicted["sess-revoke-1"] != conn1.ID || evicted["sess-revoke-2"] != conn2.ID {
		t.Fatalf("expected both sessions evicted, got %+v", evicted)
	}

	for _, sid := range []string{"sess-revoke-1", "sess-revoke-2"} {
		c, err := repo.FindConnectionBySessionID(ctx, sid)
		if err != nil || c == nil {
			t.Fatalf("find connection %s: %v", sid, err)
		}
		if c.Status != ConnectionStatusDisconnected || c.DisconnectedAt == nil || c.DisconnectReason != "agent_revoked" {
			t.Fatalf("unexpected closed connection state for %s: %+v", sid, c)
		}
	}

	// Verify connection.closed events were published for both connections.
	closedEvents := 0
	deadline := time.After(200 * time.Millisecond)
	for closedEvents < 2 {
		select {
		case evt := <-evtCh:
			if evt.Type == "connection.closed" && evt.AgentID == agentID.String() {
				closedEvents++
			}
		case <-deadline:
			t.Fatalf("expected 2 connection.closed events, got %d", closedEvents)
		}
	}
}
