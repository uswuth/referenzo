package mcpagents

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

type stubSessionRepo struct {
	McpAgentRepositoryInterface
	mu      sync.Mutex
	bySess  map[string]*McpAgentConnection
	created int
	events  []*McpRequestEvent
}

func (s *stubSessionRepo) MarkConnectionInitialized(_ context.Context, _ string, _ ConnectionInitUpdate) error {
	return nil
}

func (s *stubSessionRepo) UpdateAgentStatus(_ context.Context, _ uuid.UUID, _ AgentStatus, _ *time.Time, _ time.Time) error {
	return nil
}

func (s *stubSessionRepo) CloseConnection(_ context.Context, _ string, _ ConnectionStatus, _ string, _ time.Time) error {
	return nil
}

func (s *stubSessionRepo) MarkAgentDisconnectedIfIdle(_ context.Context, _ uuid.UUID, _ time.Time) (bool, error) {
	return false, nil
}

func (s *stubSessionRepo) RecordRequestEvent(_ context.Context, evt *McpRequestEvent) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	copyEvt := *evt
	s.events = append(s.events, &copyEvt)
	return nil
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
	if reconnInfo.ConnectionID.Version() != 7 || reconnInfo.ConnectionID.Variant() != uuid.RFC4122 {
		t.Fatalf("expected McpAgentConnection.ID to be RFC4122 UUIDv7, got v%d (%s)", reconnInfo.ConnectionID.Version(), reconnInfo.ConnectionID)
	}
}

func TestMcpLifecycleEventsUseUUIDv7IDAndUUIDv4RequestID(t *testing.T) {
	ctx := context.Background()
	now := time.Now().UTC()
	wsID := uuid.New()
	agentID := uuid.New()
	ownerID := uuid.New()
	corrID := uuid.NewString()

	repo := &stubSessionRepo{}
	srv := &McpProtocolServer{
		Repository: repo,
		sessions:   make(map[string]activeSessionInfo),
	}
	auth := &authenticatedAgent{
		AgentID:       agentID,
		WorkspaceID:   wsID,
		OwnerUserID:   ownerID,
		CorrelationID: corrID,
		Transport:     TransportHTTPLoopback,
	}

	info, err := srv.ensureConnection(ctx, "sess-uuidv7", auth, now)
	if err != nil {
		t.Fatalf("ensureConnection: %v", err)
	}
	if info.ConnectionID.Version() != 7 || info.ConnectionID.Variant() != uuid.RFC4122 {
		t.Fatalf("McpAgentConnection.ID expected v7 RFC4122, got v%d (%s)", info.ConnectionID.Version(), info.ConnectionID)
	}

	srv.captureInitialize(ctx, "sess-uuidv7", &info.ConnectionID, auth, &mcp.InitializeParams{ProtocolVersion: "2025-06-18"}, now)
	srv.handleDisconnect(ctx, "sess-uuidv7", auth, ConnectionStatusDisconnected, "")

	if len(repo.events) != 2 {
		t.Fatalf("expected 2 lifecycle events, got %d", len(repo.events))
	}
	for _, evt := range repo.events {
		if evt.ID.Version() != 7 || evt.ID.Variant() != uuid.RFC4122 {
			t.Fatalf("%s McpRequestEvent.ID expected v7 RFC4122, got v%d (%s)", evt.EventType, evt.ID.Version(), evt.ID)
		}
		reqUUID, err := uuid.Parse(evt.RequestID)
		if err != nil || reqUUID.Version() != 4 {
			t.Fatalf("%s RequestID expected UUIDv4, got %q (err=%v)", evt.EventType, evt.RequestID, err)
		}
		corrUUID, err := uuid.Parse(evt.CorrelationID)
		if err != nil || corrUUID.Version() != 4 {
			t.Fatalf("%s CorrelationID expected UUIDv4, got %q (err=%v)", evt.EventType, evt.CorrelationID, err)
		}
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
