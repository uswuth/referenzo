package retrieval

import (
	"time"

	"github.com/google/uuid"

	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

const (
	CapContextRetrieve   secauthz.Capability = "context.retrieve"
	CapRetrievalExplRead secauthz.Capability = "retrieval.explain.read"
	DefaultTokenBudget                       = 4000
	MinTokenBudget                           = 256
	MaxTokenBudget                           = 16000
	MaxTraversalHops                         = 3
)

type ContextRetrievalDecision struct {
	ID               uuid.UUID       `gorm:"type:uuid;primaryKey"`
	WorkspaceID      uuid.UUID       `gorm:"type:uuid;not null"`
	ContextSpaceID   uuid.UUID       `gorm:"type:uuid;not null"`
	GraphID          uuid.UUID       `gorm:"type:uuid;not null"`
	SpaceVersion     int64           `gorm:"not null"`
	GraphVersion     int64           `gorm:"not null"`
	DirectiveID      *uuid.UUID      `gorm:"type:uuid"`
	DirectiveVersion *int64          `gorm:""`
	SnapshotDigest   string          `gorm:"type:text;not null"`
	SnapshotAt       time.Time       `gorm:"not null"`
	ActorID          uuid.UUID       `gorm:"type:uuid;not null"`
	ActorType        secid.ActorType `gorm:"type:text;not null"`
	EntryPointKind   string          `gorm:"type:text;not null"`
	EntryPointID     *uuid.UUID      `gorm:"type:uuid"`
	TaskRef          string          `gorm:"type:text;not null;default:''"`
	QuerySummary     string          `gorm:"type:text;not null;default:''"`
	SelectedCount    int             `gorm:"not null;default:0"`
	ExcludedCount    int             `gorm:"not null;default:0"`
	DeniedCount      int             `gorm:"not null;default:0"`
	ConflictCount    int             `gorm:"not null;default:0"`
	Truncated        bool            `gorm:"not null;default:false"`
	CreatedAt        time.Time       `gorm:"not null"`
}

func (ContextRetrievalDecision) TableName() string { return "context_retrieval_decisions" }

type ContextRetrievalItem struct {
	RetrievalID            uuid.UUID  `gorm:"type:uuid;primaryKey"`
	NodeID                 uuid.UUID  `gorm:"type:uuid;primaryKey"`
	NodeVersion            int64      `gorm:"not null"`
	Disposition            string     `gorm:"type:text;not null"`
	SelectionReason        string     `gorm:"type:text;primaryKey"`
	ViaRelationshipID      *uuid.UUID `gorm:"type:uuid"`
	ViaRelationshipVersion *int64     `gorm:""`
	RelevanceScore         *float64   `gorm:""`
}

func (ContextRetrievalItem) TableName() string { return "context_retrieval_items" }

type EntryPointSpec struct {
	Kind string `json:"kind" validate:"required,oneof=directive entry_point node task_query"`
	ID   string `json:"id" validate:"omitempty,uuid"`
	Slug string `json:"slug" validate:"omitempty,max=100"`
}

type TraversalSpec struct {
	IncludeDescendants bool     `json:"include_descendants"`
	MaxDepth           int      `json:"max_depth"`
	RelationshipTypes  []string `json:"relationship_types"`
	MaxHops            int      `json:"max_hops"`
}

type RetrieveRequest struct {
	EntryPoint        EntryPointSpec `json:"entry_point" validate:"required"`
	Task              string         `json:"task" validate:"max=2000"`
	TaskRef           string         `json:"task_ref" validate:"max=128"`
	IncludeRefs       []string       `json:"include_refs"`
	Traversal         TraversalSpec  `json:"traversal"`
	IncludeDeprecated bool           `json:"include_deprecated"`
	TokenBudget       int            `json:"token_budget"`
}

type SnapshotDTO struct {
	ContextSpaceID   string    `json:"context_space_id"`
	SpaceVersion     int64     `json:"space_version"`
	GraphID          string    `json:"graph_id"`
	GraphVersion     int64     `json:"graph_version"`
	DirectiveID      *string   `json:"directive_id,omitempty"`
	DirectiveVersion *int64    `json:"directive_version,omitempty"`
	PolicyHash       string    `json:"policy_hash"`
	SnapshotDigest   string    `json:"snapshot_digest"`
	SnapshotAt       time.Time `json:"snapshot_at"`
}

type MandatoryConstraintDTO struct {
	NodeID            string `json:"node_id"`
	NodeVersion       int64  `json:"node_version"`
	Origin            string `json:"origin"`
	Polarity          string `json:"polarity"`
	VerificationState string `json:"verification_state"`
	Statement         string `json:"statement"`
}

type ConflictDTO struct {
	SourceNodeID      string `json:"source_node_id"`
	SourceNodeVersion int64  `json:"source_node_version"`
	Polarity          string `json:"polarity"`
	MandatoryRule     string `json:"mandatory_rule"`
	CallerInstruction string `json:"caller_instruction"`
	Resolution        string `json:"resolution"`
}

type ItemDTO struct {
	NodeID               string         `json:"node_id"`
	NodeVersion          int64          `json:"node_version"`
	Name                 string         `json:"name"`
	NodeType             string         `json:"node_type"`
	VerificationState    string         `json:"verification_state"`
	SelectionReason      string         `json:"selection_reason"`
	ContentSchemaVersion int            `json:"content_schema_version"`
	ContentDoc           map[string]any `json:"content_doc"`
}

type ExplanationItemDTO struct {
	NodeID      string `json:"node_id"`
	NodeVersion int64  `json:"node_version"`
	Reason      string `json:"reason"`
}

type ExplanationDTO struct {
	Selected    []ExplanationItemDTO `json:"selected"`
	Excluded    []ExplanationItemDTO `json:"excluded"`
	DeniedCount int                  `json:"denied_count"`
	Truncated   bool                 `json:"truncated"`
}

type BudgetDTO struct {
	RequestedTokenBudget int    `json:"requested_token_budget"`
	MandatoryTokenCost   int    `json:"mandatory_token_cost"`
	EstimatedTotalTokens int    `json:"estimated_total_tokens"`
	MandatoryOverrun     bool   `json:"mandatory_overrun"`
	EstimationMethod     string `json:"estimation_method"`
}

type OptInHintDTO struct {
	NodeID  string `json:"node_id"`
	Name    string `json:"name"`
	Summary string `json:"summary,omitempty"`
}

type RetrieveResponseDTO struct {
	RetrievalID          string                   `json:"retrieval_id"`
	ExplanationPersisted bool                     `json:"explanation_persisted"`
	Snapshot             SnapshotDTO              `json:"snapshot"`
	Budget               BudgetDTO                `json:"budget"`
	MandatoryConstraints []MandatoryConstraintDTO `json:"mandatory_constraints"`
	Items                []ItemDTO                `json:"items"`
	Conflicts            []ConflictDTO            `json:"conflicts"`
	OptInAvailable       []OptInHintDTO           `json:"opt_in_available,omitempty"`
	Explanation          ExplanationDTO           `json:"explanation"`
}

type DecisionDetailDTO struct {
	ID               string               `json:"id"`
	ContextSpaceID   string               `json:"context_space_id"`
	SpaceVersion     int64                `json:"space_version"`
	GraphID          string               `json:"graph_id"`
	GraphVersion     int64                `json:"graph_version"`
	DirectiveID      *string              `json:"directive_id,omitempty"`
	DirectiveVersion *int64               `json:"directive_version,omitempty"`
	SnapshotDigest   string               `json:"snapshot_digest"`
	SnapshotAt       time.Time            `json:"snapshot_at"`
	CreatedAt        time.Time            `json:"created_at"`
	ActorID          string               `json:"actor_id"`
	ActorType        secid.ActorType      `json:"actor_type"`
	EntryPointKind   string               `json:"entry_point_kind"`
	SelectedCount    int                  `json:"selected_count"`
	ExcludedCount    int                  `json:"excluded_count"`
	DeniedCount      int                  `json:"denied_count"`
	ConflictCount    int                  `json:"conflict_count"`
	Truncated        bool                 `json:"truncated"`
	Items            []ExplanationItemDTO `json:"items,omitempty"`
}
