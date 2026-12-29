package relationships

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"

	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

const (
	CapRelRead   secauthz.Capability = "relationship.read"
	CapRelCreate secauthz.Capability = "relationship.create"
	CapRelUpdate secauthz.Capability = "relationship.update"
	CapRelDelete secauthz.Capability = "relationship.delete"
)

type RelationshipType string

const (
	TypeDependsOn  RelationshipType = "depends_on"
	TypeBlocks     RelationshipType = "blocks"
	TypeImplements RelationshipType = "implements"
	TypeReferences RelationshipType = "references"
	TypeRelatedTo  RelationshipType = "related_to"
)

var allowedTypes = map[RelationshipType]struct{}{
	TypeDependsOn:  {},
	TypeBlocks:     {},
	TypeImplements: {},
	TypeReferences: {},
	TypeRelatedTo:  {},
}

func IsValidType(rt RelationshipType) bool {
	_, ok := allowedTypes[rt]
	return ok
}

func RequiresAcyclic(rt RelationshipType) bool {
	return rt == TypeDependsOn || rt == TypeBlocks
}

type ContextRelationship struct {
	ID                  uuid.UUID        `gorm:"type:uuid;primaryKey"`
	ContextSpaceID      uuid.UUID        `gorm:"type:uuid;not null"`
	GraphID             uuid.UUID        `gorm:"type:uuid;not null"`
	SourceNodeID        uuid.UUID        `gorm:"type:uuid;not null"`
	TargetNodeID        uuid.UUID        `gorm:"type:uuid;not null"`
	RelationshipType    RelationshipType `gorm:"type:text;not null"`
	Label               string           `gorm:"type:text;not null;default:''"`
	Metadata            string           `gorm:"type:jsonb;not null;default:'{}'"`
	RelationshipVersion int64            `gorm:"not null;default:1"`
	CreatedBy           uuid.UUID        `gorm:"type:uuid;not null"`
	CreatedByType       secid.ActorType  `gorm:"type:text;not null"`
	CreatedAt           time.Time        `gorm:"not null"`
	UpdatedAt           time.Time        `gorm:"not null"`
}

func (ContextRelationship) TableName() string { return "context_relationships" }

type CreateRequest struct {
	SourceNodeID     string           `json:"source_node_id" validate:"required,uuid"`
	TargetNodeID     string           `json:"target_node_id" validate:"required,uuid"`
	RelationshipType RelationshipType `json:"relationship_type" validate:"required"`
	Label            string           `json:"label" validate:"max=160"`
	Metadata         map[string]any   `json:"metadata"`
}

type UpdateRequest struct {
	Label    *string        `json:"label" validate:"omitempty,max=160"`
	Metadata map[string]any `json:"metadata"`
}

type DTO struct {
	ID                  string           `json:"id"`
	ContextSpaceID      string           `json:"context_space_id"`
	GraphID             string           `json:"graph_id"`
	SourceNodeID        string           `json:"source_node_id"`
	TargetNodeID        string           `json:"target_node_id"`
	RelationshipType    RelationshipType `json:"relationship_type"`
	Label               string           `json:"label"`
	Metadata            map[string]any   `json:"metadata"`
	RelationshipVersion int64            `json:"relationship_version"`
	CreatedBy           string           `json:"created_by"`
	CreatedByType       secid.ActorType  `json:"created_by_type"`
	CreatedAt           time.Time        `json:"created_at"`
	UpdatedAt           time.Time        `json:"updated_at"`
}

func toDTO(rel *ContextRelationship) DTO {
	var meta map[string]any
	if rel.Metadata != "" {
		_ = json.Unmarshal([]byte(rel.Metadata), &meta)
	}
	if meta == nil {
		meta = map[string]any{}
	}
	return DTO{
		ID:                  rel.ID.String(),
		ContextSpaceID:      rel.ContextSpaceID.String(),
		GraphID:             rel.GraphID.String(),
		SourceNodeID:        rel.SourceNodeID.String(),
		TargetNodeID:        rel.TargetNodeID.String(),
		RelationshipType:    rel.RelationshipType,
		Label:               rel.Label,
		Metadata:            meta,
		RelationshipVersion: rel.RelationshipVersion,
		CreatedBy:           rel.CreatedBy.String(),
		CreatedByType:       rel.CreatedByType,
		CreatedAt:           rel.CreatedAt,
		UpdatedAt:           rel.UpdatedAt,
	}
}
