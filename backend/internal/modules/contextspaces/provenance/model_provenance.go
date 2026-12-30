package provenance

import (
	"time"

	"github.com/google/uuid"

	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

const (
	CapProvenanceRead   secauthz.Capability = "provenance.read"
	CapProvenanceRecord secauthz.Capability = "provenance.record"
)

type ContextProvenanceRecord struct {
	ID                uuid.UUID       `gorm:"type:uuid;primaryKey"`
	ContextSpaceID    uuid.UUID       `gorm:"type:uuid;not null"`
	NodeID            uuid.UUID       `gorm:"type:uuid;not null"`
	NodeVersion       int64           `gorm:"not null"`
	OriginType        string          `gorm:"type:text;not null"`
	SourceNodeID      *uuid.UUID      `gorm:"type:uuid"`
	SourceNodeVersion *int64          `gorm:""`
	SourceURI         string          `gorm:"type:text;not null;default:''"`
	SourceRef         string          `gorm:"type:text;not null;default:''"`
	SourceHash        string          `gorm:"type:text;not null;default:''"`
	Note              string          `gorm:"type:text;not null;default:''"`
	ActorID           uuid.UUID       `gorm:"type:uuid;not null"`
	ActorType         secid.ActorType `gorm:"type:text;not null"`
	CreatedAt         time.Time       `gorm:"not null"`
}

func (ContextProvenanceRecord) TableName() string { return "context_provenance_records" }

type CreateRequest struct {
	NodeVersion       int64   `json:"node_version" validate:"required,min=1"`
	OriginType        string  `json:"origin_type" validate:"required,oneof=user agent codebase_import external_doc derived manual_verification"`
	SourceNodeID      *string `json:"source_node_id" validate:"omitempty,uuid"`
	SourceNodeVersion *int64  `json:"source_node_version" validate:"omitempty,min=1"`
	SourceURI         string  `json:"source_uri" validate:"max=1024"`
	SourceRef         string  `json:"source_ref" validate:"max=256"`
	SourceHash        string  `json:"source_hash" validate:"max=128"`
	Note              string  `json:"note" validate:"max=1000"`
}

type DTO struct {
	ID                string          `json:"id"`
	ContextSpaceID    string          `json:"context_space_id"`
	NodeID            string          `json:"node_id"`
	NodeVersion       int64           `json:"node_version"`
	OriginType        string          `json:"origin_type"`
	SourceNodeID      *string         `json:"source_node_id,omitempty"`
	SourceNodeVersion *int64          `json:"source_node_version,omitempty"`
	SourceURI         string          `json:"source_uri"`
	SourceRef         string          `json:"source_ref"`
	SourceHash        string          `json:"source_hash"`
	Note              string          `json:"note"`
	ActorID           string          `json:"actor_id"`
	ActorType         secid.ActorType `json:"actor_type"`
	CreatedAt         time.Time       `json:"created_at"`
}

func toDTO(p *ContextProvenanceRecord) DTO {
	var srcID *string
	if p.SourceNodeID != nil {
		s := p.SourceNodeID.String()
		srcID = &s
	}
	return DTO{
		ID:                p.ID.String(),
		ContextSpaceID:    p.ContextSpaceID.String(),
		NodeID:            p.NodeID.String(),
		NodeVersion:       p.NodeVersion,
		OriginType:        p.OriginType,
		SourceNodeID:      srcID,
		SourceNodeVersion: p.SourceNodeVersion,
		SourceURI:         p.SourceURI,
		SourceRef:         p.SourceRef,
		SourceHash:        p.SourceHash,
		Note:              p.Note,
		ActorID:           p.ActorID.String(),
		ActorType:         p.ActorType,
		CreatedAt:         p.CreatedAt,
	}
}
