package mcpagents

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
)

type stubSessionRepo struct {
	McpAgentRepositoryInterface
	mu      sync.Mutex
	bySess  map[string]*McpAgentConnection
	created int
}

func (s *stubSessionRepo) FindConnectionBySessionID(_ context.Context, sessionID string) (*McpAgentConnection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.bySess == nil {
		return nil, nil
	}
	conn := s.bySess[sessionID]
	if conn == nil {
		return nil, nil
	}
	copyConn := *conn
	return &copyConn, nil
}

func (s *stubSessionRepo) CreateConnection(_ context.Context, conn *McpAgentConnection) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.bySess == nil {
		s.bySess = make(map[string]*McpAgentConnection)
	}
	copyConn := *conn
	s.bySess[conn.SessionID] = &copyConn
	s.created++
	return nil
}

func TestEnsureConnectionRejectsDisconnectedSession(t *testing.T) {
	ctx := context.Background()
	now := time.Now().UTC()
	wsID := uuid.New()
	agentID := uuid.New()
	ownerID := uuid.New()
	disconnectedAt := now.Add(-time.Minute)

	repo := &stubSessionRepo{
		bySess: map[string]*McpAgentConnection{
			"sess-dead": {
				ID:             uuid.New(),
				SessionID:      "sess-dead",
				AgentID:        agentID,
				WorkspaceID:    wsID,
				OwnerUserID:    ownerID,
				Status:         ConnectionStatusDisconnected,
				DisconnectedAt: &disconnectedAt,
			},
			"sess-dead-status-only": {
				ID:          uuid.New(),
				SessionID:   "sess-dead-status-only",
				AgentID:     agentID,
				WorkspaceID: wsID,
				OwnerUserID: ownerID,
				Status:      ConnectionStatusDisconnected,
			},
			"sess-live": {
				ID:          uuid.New(),
				SessionID:   "sess-live",
				AgentID:     agentID,
				WorkspaceID: wsID,
				OwnerUserID: ownerID,
				Status:      ConnectionStatusInitialized,
			},
		},
	}

	srv := &McpProtocolServer{
		Repository: repo,
		sessions:   make(map[string]activeSessionInfo),
	}
	auth := &authenticatedAgent{
		AgentID:     agentID,
		WorkspaceID: wsID,
		OwnerUserID: ownerID,
		Transport:   TransportHTTPLoopback,
	}

	if _, err := srv.ensureConnection(ctx, "sess-dead", auth, now); err == nil {
		t.Fatal("expected error when re-initializing a disconnected session with DisconnectedAt set")
	}
	if _, ok := srv.sessions["sess-dead"]; ok {
		t.Fatal("disconnected session must not be cached in memory")
	}

	if _, err := srv.ensureConnection(ctx, "sess-dead-status-only", auth, now); err == nil {
		t.Fatal("expected error when re-initializing a session with ConnectionStatusDisconnected")
	}
	if _, ok := srv.sessions["sess-dead-status-only"]; ok {
		t.Fatal("disconnected-status session must not be cached in memory")
	}

	if _, ok := srv.lookupSession(ctx, "sess-dead"); ok {
		t.Fatal("lookupSession must not return disconnected session")
	}
	if _, ok := srv.lookupSession(ctx, "sess-dead-status-only"); ok {
		t.Fatal("lookupSession must not return disconnected-status session")
	}

	// Active session is still cached and returned cleanly.
	liveInfo, err := srv.ensureConnection(ctx, "sess-live", auth, now)
	if err != nil {
		t.Fatalf("expected active session to succeed, got %v", err)
	}
	if liveInfo.ConnectionID != repo.bySess["sess-live"].ID {
		t.Fatalf("expected live connection ID %s, got %s", repo.bySess["sess-live"].ID, liveInfo.ConnectionID)
	}

	// Reconnecting with a fresh sessionID creates and caches a new connection.
	reconnInfo, err := srv.ensureConnection(ctx, "sess-fresh", auth, now)
	if err != nil {
		t.Fatalf("expected fresh reconnect session to succeed, got %v", err)
	}
	if reconnInfo.ConnectionID == repo.bySess["sess-dead"].ID {
		t.Fatal("reconnected session must get a new connection ID")
	}
	if repo.created != 1 {
		t.Fatalf("expected 1 created connection, got %d", repo.created)
	}
}

func TestEvictSessionPreservesNewerConnectionAndIsConcurrentSafe(t *testing.T) {
	oldID := uuid.New()
	newID := uuid.New()
	agentID := uuid.New()
	wsID := uuid.New()

	srv := &McpProtocolServer{
		sessions: map[string]activeSessionInfo{
			"sess-shared": {
				ConnectionID: newID,
				AgentID:      agentID,
				WorkspaceID:  wsID,
			},
		},
	}

	// Stale eviction with older connection ID must preserve newer session.
	srv.EvictSession("sess-shared", oldID)
	srv.mu.RLock()
	info, ok := srv.sessions["sess-shared"]
	srv.mu.RUnlock()
	if !ok || info.ConnectionID != newID {
		t.Fatalf("expected newer session %s preserved after stale evict, got ok=%v id=%v", newID, ok, info.ConnectionID)
	}

	// Matching eviction removes the session.
	srv.EvictSession("sess-shared", newID)
	srv.mu.RLock()
	_, ok = srv.sessions["sess-shared"]
	srv.mu.RUnlock()
	if ok {
		t.Fatal("expected session removed when evicted with matching connection ID")
	}

	// Concurrent stale evictions against a live session must not remove it.
	srv.mu.Lock()
	srv.sessions["sess-race"] = activeSessionInfo{ConnectionID: newID, AgentID: agentID, WorkspaceID: wsID}
	srv.mu.Unlock()

	var wg sync.WaitGroup
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			srv.EvictSession("sess-race", uuid.New())
		}()
	}
	wg.Wait()

	srv.mu.RLock()
	info, ok = srv.sessions["sess-race"]
	srv.mu.RUnlock()
	if !ok || info.ConnectionID != newID {
		t.Fatalf("expected session %s to survive concurrent stale evictions, got ok=%v id=%v", newID, ok, info.ConnectionID)
	}
}
