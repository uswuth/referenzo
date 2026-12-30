package proposals

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"

	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

const (
	CapProposalCreate secauthz.Capability = "proposal.create"
	CapProposalRead   secauthz.Capability = "proposal.read"
	CapProposalCancel secauthz.Capability = "proposal.cancel"
	CapProposalDecide secauthz.Capability = "verification.decide"
)

const (
	DefaultExpiry    = 7 * 24 * time.Hour
	DefaultListLimit = 50
	MaxListLimit     = 100
)

type ContextChangeProposal struct {
	ID                   uuid.UUID       `gorm:"type:uuid;primaryKey"`
	WorkspaceID          uuid.UUID       `gorm:"type:uuid;not null"`
	ContextSpaceID       uuid.UUID       `gorm:"type:uuid;not null"`
	GraphID              uuid.UUID       `gorm:"type:uuid;not null"`
	TargetKind           string          `gorm:"type:text;not null"`
	TargetNodeID         *uuid.UUID      `gorm:"type:uuid"`
	TargetRelationshipID *uuid.UUID      `gorm:"type:uuid"`
	TargetDirectiveID    *uuid.UUID      `gorm:"type:uuid"`
	Operation            string          `gorm:"type:text;not null"`
	BaseVersion          *int64          `gorm:""`
	IdempotencyKey       string          `gorm:"type:text;not null"`
	PayloadHash          *string         `gorm:"type:text"`
	Payload              string          `gorm:"type:jsonb;not null"`
	Rationale            string          `gorm:"type:text;not null;default:''"`
	Status               string          `gorm:"type:text;not null;default:'pending'"`
	ProposedBy           uuid.UUID       `gorm:"type:uuid;not null"`
	ProposedByType       secid.ActorType `gorm:"type:text;not null"`
	DecidedBy            *uuid.UUID      `gorm:"type:uuid"`
	DecidedReason        string          `gorm:"type:text;not null;default:''"`
	AppliedEntityID      *uuid.UUID      `gorm:"type:uuid"`
	AppliedVersion       *int64          `gorm:""`
	ExpiresAt            time.Time       `gorm:"not null"`
	CreatedAt            time.Time       `gorm:"not null"`
	DecidedAt            *time.Time      `gorm:""`
	AppliedAt            *time.Time      `gorm:""`
}

func (ContextChangeProposal) TableName() string { return "context_change_proposals" }

type CreateRequest struct {
	TargetKind           string         `json:"target_kind" validate:"required,oneof=node relationship directive verification"`
	TargetNodeID         *string        `json:"target_node_id" validate:"omitempty,uuid"`
	TargetRelationshipID *string        `json:"target_relationship_id" validate:"omitempty,uuid"`
	TargetDirectiveID    *string        `json:"target_directive_id" validate:"omitempty,uuid"`
	Operation            string         `json:"operation" validate:"required,oneof=create update move archive delete verify"`
	BaseVersion          *int64         `json:"base_version" validate:"omitempty,min=1"`
	IdempotencyKey       string         `json:"idempotency_key" validate:"required,min=1,max=128"`
	Payload              map[string]any `json:"payload" validate:"required"`
	Rationale            string         `json:"rationale" validate:"max=1000"`
}

type DecideRequest struct {
	Reason string `json:"reason" validate:"max=1000"`
}

type ListQuery struct {
	Status string `json:"status"`
	Limit  int    `json:"limit"`
	Offset int    `json:"offset"`
}

type PageDTO struct {
	Items  []DTO `json:"items"`
	Total  int64 `json:"total"`
	Limit  int   `json:"limit"`
	Offset int   `json:"offset"`
}

type DTO struct {
	ID                   string          `json:"id"`
	WorkspaceID          string          `json:"workspace_id"`
	ContextSpaceID       string          `json:"context_space_id"`
	GraphID              string          `json:"graph_id"`
	TargetKind           string          `json:"target_kind"`
	TargetNodeID         *string         `json:"target_node_id,omitempty"`
	TargetRelationshipID *string         `json:"target_relationship_id,omitempty"`
	TargetDirectiveID    *string         `json:"target_directive_id,omitempty"`
	Operation            string          `json:"operation"`
	BaseVersion          *int64          `json:"base_version,omitempty"`
	IdempotencyKey       string          `json:"idempotency_key"`
	Payload              map[string]any  `json:"payload"`
	Rationale            string          `json:"rationale"`
	Status               string          `json:"status"`
	ProposedBy           string          `json:"proposed_by"`
	ProposedByType       secid.ActorType `json:"proposed_by_type"`
	DecidedBy            *string         `json:"decided_by,omitempty"`
	DecidedReason        string          `json:"decided_reason"`
	AppliedEntityID      *string         `json:"applied_entity_id,omitempty"`
	AppliedVersion       *int64          `json:"applied_version,omitempty"`
	ExpiresAt            time.Time       `json:"expires_at"`
	CreatedAt            time.Time       `json:"created_at"`
	DecidedAt            *time.Time      `json:"decided_at,omitempty"`
	AppliedAt            *time.Time      `json:"applied_at,omitempty"`
}

func ptrStr(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func toDTO(p *ContextChangeProposal) DTO {
	var payload map[string]any
	_ = json.Unmarshal([]byte(p.Payload), &payload)
	if payload == nil {
		payload = map[string]any{}
	}
	return DTO{
		ID:                   p.ID.String(),
		WorkspaceID:          p.WorkspaceID.String(),
		ContextSpaceID:       p.ContextSpaceID.String(),
		GraphID:              p.GraphID.String(),
		TargetKind:           p.TargetKind,
		TargetNodeID:         ptrStr(p.TargetNodeID),
		TargetRelationshipID: ptrStr(p.TargetRelationshipID),
		TargetDirectiveID:    ptrStr(p.TargetDirectiveID),
		Operation:            p.Operation,
		BaseVersion:          p.BaseVersion,
		IdempotencyKey:       p.IdempotencyKey,
		Payload:              payload,
		Rationale:            p.Rationale,
		Status:               p.Status,
		ProposedBy:           p.ProposedBy.String(),
		ProposedByType:       p.ProposedByType,
		DecidedBy:            ptrStr(p.DecidedBy),
		DecidedReason:        p.DecidedReason,
		AppliedEntityID:      ptrStr(p.AppliedEntityID),
		AppliedVersion:       p.AppliedVersion,
		ExpiresAt:            p.ExpiresAt,
		CreatedAt:            p.CreatedAt,
		DecidedAt:            p.DecidedAt,
		AppliedAt:            p.AppliedAt,
	}
}
