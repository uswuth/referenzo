package discovery_test

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/discovery"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestDiscovery_BestSpaceSelectionDeterminismAndNeighbor(t *testing.T) {
	wsID := uuid.New()
	spAuth := uuid.New()
	spBilling := uuid.New()
	gAuth := uuid.New()
	gBilling := uuid.New()

	dirAuth := uuid.New()
	nToken := uuid.New()
	nRefresh := uuid.New()
	dirBilling := uuid.New()
	nInvoice := uuid.New()

	input := discovery.DiscoveryInput{
		WorkspaceID: wsID,
		Query: discovery.DiscoveryQuery{
			Task: "Implement refresh token rotation",
			Tags: []string{"auth"},
		},
		Spaces: []discovery.UniverseSpace{
			{
				ID: spBilling, WorkspaceID: wsID, GraphID: gBilling, Name: "Billing", Description: "Payments and invoices",
				Directives: []discovery.UniverseDirective{
					{ID: dirBilling, ContextSpaceID: spBilling, GraphID: gBilling, MasterNodeID: nInvoice, Name: "Invoices", Description: "Invoice generation"},
				},
				Nodes: []discovery.UniverseNode{
					{ID: nInvoice, ContextSpaceID: spBilling, GraphID: gBilling, DirectiveID: dirBilling, Name: "Invoice PDF", Summary: "PDF billing output", Tags: []string{"billing"}},
				},
			},
			{
				ID: spAuth, WorkspaceID: wsID, GraphID: gAuth, Name: "Authentication", Description: "OAuth and token rotation",
				Directives: []discovery.UniverseDirective{
					{ID: dirAuth, ContextSpaceID: spAuth, GraphID: gAuth, MasterNodeID: nToken, Name: "Authentication", Description: "Refresh token lifecycle"},
				},
				Nodes: []discovery.UniverseNode{
					{ID: nToken, ContextSpaceID: spAuth, GraphID: gAuth, DirectiveID: dirAuth, Name: "Refresh Token", Summary: "Token rotation policy", Tags: []string{"auth"}, IsMasterNode: true},
					{ID: nRefresh, ContextSpaceID: spAuth, GraphID: gAuth, DirectiveID: dirAuth, Name: "Session Store", Summary: "Stores active sessions"},
				},
				Relationships: []discovery.UniverseRelationship{
					{ID: uuid.New(), ContextSpaceID: spAuth, GraphID: gAuth, SourceNodeID: nToken, TargetNodeID: nRefresh, RelationshipType: "depends_on"},
				},
			},
		},
	}

	d := discovery.NewDeterministicDiscoverer()
	res1, err := d.Discover(context.Background(), input)
	if err != nil {
		t.Fatalf("discover failed: %v", err)
	}
	res2, err := d.Discover(context.Background(), input)
	if err != nil {
		t.Fatalf("second discover failed: %v", err)
	}
	if res1.SelectedSpaceID != spAuth.String() {
		t.Fatalf("expected spAuth selected, got %s", res1.SelectedSpaceID)
	}
	if len(res1.DirectiveIDs) != 1 || res1.DirectiveIDs[0] != dirAuth.String() {
		t.Fatalf("expected dirAuth preserved in DirectiveIDs bucket, got %+v", res1.DirectiveIDs)
	}
	if res1.RecommendedScope != contextpacks.ScopeSelectedNodes {
		t.Fatalf("expected selected_node_ids when node scores higher than directive, got %s", res1.RecommendedScope)
	}

	// Neighbor nRefresh should be included via dependency_neighbor.
	foundNeighbor := false
	for _, nm := range res1.NodeMatches {
		if nm.ID == nRefresh.String() {
			for _, r := range nm.Reasons {
				if r == "dependency_neighbor" {
					foundNeighbor = true
				}
			}
		}
	}
	if !foundNeighbor {
		t.Fatalf("expected nRefresh boosted as dependency_neighbor, got %+v", res1.NodeMatches)
	}

	// Determinism: identical inputs produce byte-identical JSON results.
	b1, _ := json.Marshal(res1)
	b2, _ := json.Marshal(res2)
	if string(b1) != string(b2) {
		t.Fatalf("non-deterministic discovery result:\n%s\nvs\n%s", b1, b2)
	}
}

func TestDiscovery_ConfidenceThresholdAndSeparation(t *testing.T) {
	wsID := uuid.New()
	sp1 := uuid.New()
	sp2 := uuid.New()
	g1 := uuid.New()
	g2 := uuid.New()

	d := discovery.NewDeterministicDiscoverer()

	// 1. Below minimum threshold -> NO_CONFIDENT_CONTEXT_MATCH
	lowInput := discovery.DiscoveryInput{
		WorkspaceID: wsID,
		Query:       discovery.DiscoveryQuery{Task: "unrelated query xyz"},
		Spaces: []discovery.UniverseSpace{
			{
				ID: sp1, WorkspaceID: wsID, GraphID: g1, Name: "Auth",
				Nodes: []discovery.UniverseNode{
					{ID: uuid.New(), ContextSpaceID: sp1, GraphID: g1, Name: "JWT", Summary: "Token signing keys"},
				},
			},
		},
	}
	if _, err := d.Discover(context.Background(), lowInput); !errors.Is(err, discovery.ErrNoConfidentContextMatch) {
		t.Fatalf("expected ErrNoConfidentContextMatch below threshold, got %v", err)
	}

	// 2. Two Spaces with identical high scores -> insufficient separation -> NO_CONFIDENT_CONTEXT_MATCH
	tieInput := discovery.DiscoveryInput{
		WorkspaceID: wsID,
		Query:       discovery.DiscoveryQuery{Task: "authentication"},
		Spaces: []discovery.UniverseSpace{
			{
				ID: sp1, WorkspaceID: wsID, GraphID: g1, Name: "Authentication",
				Directives: []discovery.UniverseDirective{
					{ID: uuid.New(), ContextSpaceID: sp1, GraphID: g1, Name: "Authentication"},
				},
			},
			{
				ID: sp2, WorkspaceID: wsID, GraphID: g2, Name: "Authentication",
				Directives: []discovery.UniverseDirective{
					{ID: uuid.New(), ContextSpaceID: sp2, GraphID: g2, Name: "Authentication"},
				},
			},
		},
	}
	if _, err := d.Discover(context.Background(), tieInput); !errors.Is(err, discovery.ErrNoConfidentContextMatch) {
		t.Fatalf("expected ErrNoConfidentContextMatch on insufficient separation, got %v", err)
	}
}

func TestDiscovery_ScoringCapNormalizationWorkspaceAndCancellation(t *testing.T) {
	wsID := uuid.New()
	otherWS := uuid.New()
	spLocal := uuid.New()
	spForeign := uuid.New()
	nLocal := uuid.New()
	nForeign := uuid.New()

	// All signals firing at once must still cap at 1.0 (120.0 raw).
	in := discovery.DiscoveryInput{
		WorkspaceID: wsID,
		Query: discovery.DiscoveryQuery{
			Task:            "Refresh Token",
			ExplicitNodeIDs: []uuid.UUID{nLocal},
			Tags:            []string{"auth"},
		},
		Spaces: []discovery.UniverseSpace{
			{
				ID: spForeign, WorkspaceID: otherWS, GraphID: uuid.New(), Name: "Refresh Token",
				Nodes: []discovery.UniverseNode{
					{ID: nForeign, ContextSpaceID: spForeign, Name: "Refresh Token", Summary: "Refresh Token", Tags: []string{"auth"}},
				},
			},
			{
				ID: spLocal, WorkspaceID: wsID, GraphID: uuid.New(), Name: "Auth Space",
				Nodes: []discovery.UniverseNode{
					{ID: nLocal, ContextSpaceID: spLocal, Name: "Refresh Token", Summary: "Refresh Token policy", Tags: []string{"auth"}},
				},
			},
		},
	}

	d := discovery.NewDeterministicDiscoverer()
	res, err := d.Discover(context.Background(), in)
	if err != nil {
		t.Fatalf("discover failed: %v", err)
	}
	// Cross-Workspace space must be ignored completely.
	for _, sr := range res.SpaceRankings {
		if sr.SpaceID == spForeign.String() {
			t.Fatalf("cross-Workspace space leaked into rankings: %+v", res.SpaceRankings)
		}
	}
	if len(res.NodeMatches) != 1 {
		t.Fatalf("expected 1 node match, got %d", len(res.NodeMatches))
	}
	// 100 + min((80 + 50 + 35) * 0.25, 20) = 100 + 20 = 120 -> 1.0
	if math.Abs(res.NodeMatches[0].RawScore-120.0) > 1e-6 || math.Abs(res.NodeMatches[0].Score-1.0) > 1e-6 {
		t.Fatalf("expected capped raw=120.0 norm=1.0, got raw=%f norm=%f", res.NodeMatches[0].RawScore, res.NodeMatches[0].Score)
	}

	// Cancellation aborts immediately.
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := d.Discover(ctx, in); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}
}

func TestDiscovery_PostgresAuthorizedUniverseIsolation(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Fatal("TEST_DATABASE_URL must be set for PostgreSQL tests (never falls back to DATABASE_URL)")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatalf("connect test db: %v", err)
	}

	now := time.Now().UTC()
	userID := shared.NewID()
	wsA := shared.NewID()
	wsB := shared.NewID()
	agentID := shared.NewID()

	// Seed user & two Workspaces.
	if err := db.Exec(`
		INSERT INTO users (id, status, credentials_version, created_at, updated_at)
		VALUES (?, 'active', 1, ?, ?)
	`, userID, now, now).Error; err != nil {
		t.Fatalf("seed user: %v", err)
	}
	for _, ws := range []struct {
		id   uuid.UUID
		name string
	}{{wsA, "WS-A"}, {wsB, "WS-B"}} {
		if err := db.Exec(`
			INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at)
			VALUES (?, ?, ?, '', ?, ?, ?)
		`, ws.id, ws.name, strings.ToLower(ws.name)+"-"+ws.id.String()[24:], userID, now, now).Error; err != nil {
			t.Fatalf("seed workspace: %v", err)
		}
	}

	seedSpace := func(wsID uuid.UUID, name, dirName, nodeName string) (uuid.UUID, uuid.UUID, uuid.UUID, uuid.UUID) {
		spID := shared.NewID()
		gID := shared.NewID()
		dID := shared.NewID()
		nID := shared.NewID()
		if err := db.Exec(`
			INSERT INTO context_spaces (id, workspace_id, name, slug, description, status, space_version, created_by, created_by_type, created_at, updated_at)
			VALUES (?, ?, ?, ?, '', 'active', 1, ?, 'admin', ?, ?)
		`, spID, wsID, name, "sp-"+spID.String()[24:], userID, now, now).Error; err != nil {
			t.Fatalf("seed space: %v", err)
		}
		if err := db.Exec(`
			INSERT INTO context_graphs (id, context_space_id, workspace_id, graph_version, created_at, updated_at)
			VALUES (?, ?, ?, 1, ?, ?)
		`, gID, spID, wsID, now, now).Error; err != nil {
			t.Fatalf("seed graph: %v", err)
		}
		if err := db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Exec(`
				INSERT INTO context_directives (id, context_space_id, graph_id, master_node_id, master_node_is_master, name, slug, description, status, directive_version, created_by, created_by_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, true, ?, ?, '', 'active', 1, ?, 'admin', ?, ?)
			`, dID, spID, gID, nID, dirName, "d-"+dID.String()[24:], userID, now, now).Error; err != nil {
				return err
			}
			return tx.Exec(`
				INSERT INTO context_nodes (id, context_space_id, graph_id, directive_id, name, slug, path, node_type, summary, description, content_doc, content_schema_version, content_hash, is_master_node, inheritance_policy, verification_state, status, node_version, position_x, position_y, created_by, created_by_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, 'rule', ?, '', '{"components":[]}'::jsonb, 1, 'h', true, 'always_inherit', 'verified', 'active', 1, 0, 0, ?, 'admin', ?, ?)
			`, nID, spID, gID, dID, nodeName, "n-"+nID.String()[24:], "/"+nID.String(), nodeName, userID, now, now).Error
		}); err != nil {
			t.Fatalf("seed directive and master node: %v", err)
		}
		return spID, gID, dID, nID
	}

	// Space 1 in wsA: secret higher-matching space that agent is DENIED from reading.
	spDenied, _, _, _ := seedSpace(wsA, "Refresh Token", "Refresh Token", "Refresh Token Rotation")
	// Space 2 in wsA: authorized space with moderate match.
	spAllowed, _, _, _ := seedSpace(wsA, "Authentication", "Authentication", "Refresh Token Guide")
	// Space 3 in wsB: exact match in a DIFFERENT Workspace.
	spOtherWS, _, _, _ := seedSpace(wsB, "Refresh Token", "Refresh Token", "Refresh Token")

	// Deny agent access to spDenied.
	if err := db.Exec(`
		INSERT INTO context_access_grants (
			id, workspace_id, context_space_id, space_id,
			principal_type, principal_id, capability, effect, created_by, created_at, updated_at
		) VALUES (?, ?, ?, ?, 'agent', ?, ?, 'deny', ?, ?, ?)
	`, shared.NewID(), wsA, spDenied, spDenied, agentID, string(discovery.CapDiscoveryRead), userID, now, now).Error; err != nil {
		t.Fatalf("insert space deny grant: %v", err)
	}

	agent := secid.Actor{
		ID:           agentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  wsA,
		CredentialOK: true,
		Capabilities: map[string]bool{string(discovery.CapDiscoveryRead): true},
	}

	loader := &discovery.Loader{
		DB:    db,
		Authz: secauthz.NewService(),
	}
	d := discovery.NewDeterministicDiscoverer()

	// Discover inside wsA: spDenied MUST NOT appear or influence ranking; spOtherWS MUST NOT appear.
	res, err := loader.DiscoverInWorkspace(context.Background(), wsA, agent, discovery.DiscoveryQuery{
		Task: "Refresh Token",
	}, d)
	if err != nil {
		t.Fatalf("DiscoverInWorkspace failed: %v", err)
	}
	if res.SelectedSpaceID != spAllowed.String() {
		t.Fatalf("expected authorized spAllowed selected, got %s", res.SelectedSpaceID)
	}
	raw, _ := json.Marshal(res)
	if strings.Contains(string(raw), spDenied.String()) {
		t.Fatalf("security leak: denied space %s appeared in discovery result", spDenied)
	}
	if strings.Contains(string(raw), spOtherWS.String()) {
		t.Fatalf("security leak: cross-workspace space %s appeared in discovery result", spOtherWS)
	}
}
