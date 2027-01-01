package contextpacks

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

type PackMode string

const (
	ModeSnapshot PackMode = "snapshot"
	ModeLive     PackMode = "live"
)

type PackStatus string

const (
	StatusActive   PackStatus = "active"
	StatusArchived PackStatus = "archived"
)

type CompletenessState string

const (
	CompletenessComplete                 CompletenessState = "complete"
	CompletenessIncompleteDependencyDepth CompletenessState = "incomplete_dependency_depth"
	CompletenessIncompleteAcknowledged   CompletenessState = "incomplete_acknowledged"
)

var (
	ErrNotFound              = errors.New("context pack not found")
	ErrArchived              = errors.New("context pack is archived")
	ErrKeyConflict           = errors.New("context pack key already exists in workspace")
	ErrConfigVersionConflict = errors.New("context pack config_version conflict")
	ErrEmptySnapshot         = errors.New("context pack snapshot must contain at least one node reference")
)

type ContextPack struct {
	ID                     uuid.UUID         `gorm:"type:uuid;primaryKey"`
	WorkspaceID            uuid.UUID         `gorm:"type:uuid;not null"`
	ContextSpaceID         uuid.UUID         `gorm:"type:uuid;not null"`
	GraphID                uuid.UUID         `gorm:"type:uuid;not null"`
	PackKey                string            `gorm:"type:text;not null"`
	Name                   string            `gorm:"type:text;not null"`
	Description            string            `gorm:"type:text;not null;default:''"`
	Mode                   PackMode          `gorm:"type:text;not null;default:'snapshot'"`
	Status                 PackStatus        `gorm:"type:text;not null;default:'active'"`
	ConfigVersion          int64             `gorm:"not null;default:1"`
	RecipeVersion          int64             `gorm:"not null;default:1"`
	CurrentSnapshotVersion int64             `gorm:"not null;default:0"`
	CompletenessState      CompletenessState `gorm:"type:text;not null;default:'complete'"`
	RecipeJSONB            string            `gorm:"column:recipe_jsonb;type:jsonb;not null;default:'{}'"`
	CreatedBy              uuid.UUID         `gorm:"type:uuid;not null"`
	CreatedAt              time.Time         `gorm:"not null"`
	UpdatedAt              time.Time         `gorm:"not null"`
	ArchivedAt             *time.Time        `gorm:""`
}

func (ContextPack) TableName() string { return "context_packs" }

type ContextPackVersion struct {
	ID                      uuid.UUID         `gorm:"type:uuid;primaryKey"`
	PackID                  uuid.UUID         `gorm:"type:uuid;not null"`
	ContextSpaceID          uuid.UUID         `gorm:"type:uuid;not null"`
	GraphID                 uuid.UUID         `gorm:"type:uuid;not null"`
	SnapshotVersion         int64             `gorm:"not null"`
	GraphVersion            int64             `gorm:"not null"`
	SpaceVersion            int64             `gorm:"not null"`
	AuthorityEpoch          int64             `gorm:"not null;default:1"`
	SyncRevision            int64             `gorm:"not null;default:0"`
	CompletenessState       CompletenessState `gorm:"type:text;not null"`
	CanonicalSnapshotDigest string            `gorm:"type:text;not null"`
	PayloadJSONB            string            `gorm:"column:payload_jsonb;type:jsonb;not null"`
	TokenEstimateJSONB      string            `gorm:"column:token_estimate_jsonb;type:jsonb;not null;default:'{}'"`
	CreatedBy               uuid.UUID         `gorm:"type:uuid;not null"`
	CreatedAt               time.Time         `gorm:"not null"`
}

func (ContextPackVersion) TableName() string { return "context_pack_versions" }

type ContextPackNodeRef struct {
	PackVersionID          uuid.UUID  `gorm:"type:uuid;primaryKey"`
	ContextSpaceID         uuid.UUID  `gorm:"type:uuid;not null"`
	GraphID                uuid.UUID  `gorm:"type:uuid;not null"`
	DirectiveID            uuid.UUID  `gorm:"type:uuid;not null"`
	NodeID                 uuid.UUID  `gorm:"type:uuid;primaryKey"`
	SavedNodeVersion       int64      `gorm:"not null"`
	SavedContentHash       string     `gorm:"type:text;not null"`
	SavedStatus            string     `gorm:"type:text;not null"`
	SavedVerificationState string     `gorm:"type:text;not null"`
	SelectionReason        string     `gorm:"type:text;not null"`
	ViaRelationshipID      *uuid.UUID `gorm:"type:uuid"`
	Depth                  int        `gorm:"not null;default:0"`
}

func (ContextPackNodeRef) TableName() string { return "context_pack_node_refs" }

type ContextPackRelationshipRef struct {
	PackVersionID            uuid.UUID `gorm:"type:uuid;primaryKey"`
	ContextSpaceID           uuid.UUID `gorm:"type:uuid;not null"`
	GraphID                  uuid.UUID `gorm:"type:uuid;not null"`
	RelationshipID           uuid.UUID `gorm:"type:uuid;primaryKey"`
	SourceNodeID             uuid.UUID `gorm:"type:uuid;not null"`
	TargetNodeID             uuid.UUID `gorm:"type:uuid;not null"`
	RelationshipType         string    `gorm:"type:text;not null"`
	SavedRelationshipVersion int64     `gorm:"not null"`
	SavedStatus              string    `gorm:"type:text;not null;default:'active'"`
}

func (ContextPackRelationshipRef) TableName() string { return "context_pack_relationship_refs" }

type ContextPackAssetRef struct {
	PackVersionID       uuid.UUID `gorm:"type:uuid;primaryKey"`
	ContextSpaceID      uuid.UUID `gorm:"type:uuid;not null"`
	GraphID             uuid.UUID `gorm:"type:uuid;not null"`
	AssetID             uuid.UUID `gorm:"type:uuid;primaryKey"`
	NodeID              uuid.UUID `gorm:"type:uuid;primaryKey"`
	ComponentID         uuid.UUID `gorm:"type:uuid;primaryKey"`
	SavedAssetVersion   int64     `gorm:"not null"`
	SavedSHA256Checksum string    `gorm:"column:saved_sha256_checksum;type:text;not null"`
	SavedStatus         string    `gorm:"type:text;not null"`
}

func (ContextPackAssetRef) TableName() string { return "context_pack_asset_refs" }

type ContextPackDirectiveRef struct {
	PackVersionID         uuid.UUID `gorm:"type:uuid;primaryKey"`
	ContextSpaceID        uuid.UUID `gorm:"type:uuid;not null"`
	GraphID               uuid.UUID `gorm:"type:uuid;not null"`
	DirectiveID           uuid.UUID `gorm:"type:uuid;primaryKey"`
	SavedDirectiveVersion int64     `gorm:"not null"`
	SavedDirectiveStatus  string    `gorm:"type:text;not null"`
}

func (ContextPackDirectiveRef) TableName() string { return "context_pack_directive_refs" }

// CreateSnapshotInput contains all validated snapshot records to persist
// atomically under the v2.2 lock-before-BEGIN REPEATABLE READ contract.
type CreateSnapshotInput struct {
	PackID                  uuid.UUID
	WorkspaceID             uuid.UUID
	ContextSpaceID          uuid.UUID
	GraphID                 uuid.UUID
	CompletenessState       CompletenessState
	CanonicalSnapshotDigest string
	PayloadJSONB            string
	TokenEstimateJSONB      string
	CreatedBy               uuid.UUID
	NodeRefs                []ContextPackNodeRef
	RelationshipRefs        []ContextPackRelationshipRef
	AssetRefs               []ContextPackAssetRef
	DirectiveRefs           []ContextPackDirectiveRef
}

// UpdateConfigInput updates mutable Pack configuration with optimistic concurrency
// against base_config_version. Scope columns remain immutable at the DB layer.
type UpdateConfigInput struct {
	PackID            uuid.UUID
	ContextSpaceID    uuid.UUID
	BaseConfigVersion int64
	Name              *string
	Description       *string
	Mode              *PackMode
	RecipeJSONB       *string
	UpdatedAt         time.Time
}
