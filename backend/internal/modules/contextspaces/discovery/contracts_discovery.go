package discovery

import (
	"context"
	"errors"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
)

// Frozen v1.2 scoring weights & thresholds. Evaluate against test fixtures
// before tuning.
const (
	WeightExplicitNodeID       = 100.0
	WeightExplicitDirectiveID  = 90.0
	WeightExactNodeTitle       = 80.0
	WeightExactDirectiveName   = 75.0
	WeightNodeSummary          = 50.0
	WeightDirectiveDescription = 40.0
	WeightTagMatch             = 35.0
	WeightPartialTokenMatch    = 15.0
	WeightDependencyNeighbor   = 10.0

	SecondaryBonusRate            = 0.25
	SecondaryBonusCap             = 20.0
	MaxRawScore                   = 120.0
	DefaultMinConfidentSpaceScore = 0.35
	DefaultMinSpaceSeparation     = 0.10

	MethodDeterministicV1 = "deterministic_v1"
)

// ErrNoConfidentContextMatch is returned when no authorized Context Space meets
// the confidence score and separation thresholds.
var ErrNoConfidentContextMatch = errors.New("NO_CONFIDENT_CONTEXT_MATCH: no authorized context space matched with sufficient confidence")

// Discoverer is intentionally independent of PostgreSQL and MCP so future
// SemanticDiscoverer / HybridDiscoverer implementations can plug into the same
// boundary without changing Context Assembly or authorization.
type Discoverer interface {
	Discover(ctx context.Context, input DiscoveryInput) (DiscoveryResult, error)
}

// DiscoveryQuery represents the task-level inputs used to rank authorized
// candidates inside a single explicit Workspace.
type DiscoveryQuery struct {
	Task                 string
	Profile              string // optional explicit profile; unknown returns ErrInvalidProfile
	SpaceID              *uuid.UUID
	ExplicitDirectiveIDs []uuid.UUID
	ExplicitNodeIDs      []uuid.UUID
	Tags                 []string
	MinSpaceScore        float64 // <= 0 uses DefaultMinConfidentSpaceScore
	MinSpaceSeparation   float64 // <= 0 uses DefaultMinSpaceSeparation
}

// UniverseRelationship is an intra-Space relationship where BOTH endpoints are
// already authorized for the requesting actor.
type UniverseRelationship struct {
	ID               uuid.UUID
	ContextSpaceID   uuid.UUID
	GraphID          uuid.UUID
	SourceNodeID     uuid.UUID
	TargetNodeID     uuid.UUID
	RelationshipType string
}

// UniverseNode is an authorized, active node loaded into the discovery universe.
type UniverseNode struct {
	ID             uuid.UUID
	ContextSpaceID uuid.UUID
	GraphID        uuid.UUID
	DirectiveID    uuid.UUID
	Name           string
	Summary        string
	Description    string
	NodeType       string
	Tags           []string
	IsMasterNode   bool
}

// UniverseDirective is an authorized, active Directive loaded into the universe.
type UniverseDirective struct {
	ID             uuid.UUID
	ContextSpaceID uuid.UUID
	GraphID        uuid.UUID
	MasterNodeID   uuid.UUID
	Name           string
	Slug           string
	Description    string
}

// UniverseSpace represents one active, authorized Context Space inside the
// explicitly requested Workspace.
type UniverseSpace struct {
	ID            uuid.UUID
	WorkspaceID   uuid.UUID
	GraphID       uuid.UUID
	GraphVersion  int64
	SpaceVersion  int64
	Name          string
	Slug          string
	Description   string
	Directives    []UniverseDirective
	Nodes         []UniverseNode
	Relationships []UniverseRelationship
}

// DiscoveryInput is the immutable, already-authorized candidate universe passed
// to Discoverer.Discover. Implementations MUST NOT perform database access.
type DiscoveryInput struct {
	WorkspaceID uuid.UUID
	Query       DiscoveryQuery
	Spaces      []UniverseSpace
}

// CandidateMatch holds explainable scoring metadata for a matched Directive or node.
type CandidateMatch struct {
	Kind       string   `json:"kind"` // "directive" | "node"
	ID         string   `json:"id"`
	SpaceID    string   `json:"space_id"`
	Name       string   `json:"name"`
	RawScore   float64  `json:"raw_score"`
	Score      float64  `json:"score"` // normalized [0.0, 1.0]
	Reasons    []string `json:"reasons"`
}

// SpaceCandidate captures a Context Space's aggregated ranking score.
type SpaceCandidate struct {
	SpaceID  string   `json:"space_id"`
	Name     string   `json:"name"`
	RawScore float64  `json:"raw_score"`
	Score    float64  `json:"score"` // normalized [0.0, 1.0]
	Reasons  []string `json:"reasons"`
}

// DiscoveryResult contains structured candidate buckets (never assembled graph
// payloads or unauthorized counts). Matched Directives stay in DirectiveIDs so
// Context Assembly preserves Master Node roots instead of flattening them.
type DiscoveryResult struct {
	Method             string                      `json:"method"`
	WorkspaceID        string                      `json:"workspace_id"`
	ProfileUsed        ProfileID                   `json:"profile_used"`
	ProfileSource      ProfileSource               `json:"profile_source"`
	SelectedSpaceID    string                      `json:"selected_space_id"`
	SelectedSpaceScore float64                     `json:"selected_space_score"`
	RecommendedScope   contextpacks.SelectionScope `json:"recommended_scope"`
	DirectiveIDs       []string                    `json:"directive_ids"`
	SelectedNodeIDs    []string                    `json:"selected_node_ids"`
	FullSpace          bool                        `json:"full_space"`
	DirectiveMatches   []CandidateMatch            `json:"directive_matches"`
	NodeMatches        []CandidateMatch            `json:"node_matches"`
	SpaceRankings      []SpaceCandidate            `json:"space_rankings"`
}
