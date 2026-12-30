package access

import (
	"time"

	"github.com/google/uuid"
)

type ContextAccessGrant struct {
	ID             uuid.UUID  `gorm:"type:uuid;primaryKey"`
	WorkspaceID    uuid.UUID  `gorm:"type:uuid;not null"`
	ContextSpaceID uuid.UUID  `gorm:"type:uuid;not null"`
	PrincipalType  string     `gorm:"type:text;not null"`
	PrincipalID    uuid.UUID  `gorm:"type:uuid;not null"`
	SpaceID        *uuid.UUID `gorm:"type:uuid"`
	DirectiveID    *uuid.UUID `gorm:"type:uuid"`
	NodeID         *uuid.UUID `gorm:"type:uuid"`
	Capability     string     `gorm:"type:text;not null"`
	Effect         string     `gorm:"type:text;not null"`
	CreatedBy      uuid.UUID  `gorm:"type:uuid;not null"`
	CreatedAt      time.Time  `gorm:"not null"`
	UpdatedAt      time.Time  `gorm:"not null"`
}

func (ContextAccessGrant) TableName() string { return "context_access_grants" }

type UpsertRequest struct {
	PrincipalType string  `json:"principal_type" validate:"required,oneof=agent collaborator"`
	PrincipalID   string  `json:"principal_id" validate:"required,uuid"`
	SpaceID       *string `json:"space_id" validate:"omitempty,uuid"`
	DirectiveID   *string `json:"directive_id" validate:"omitempty,uuid"`
	NodeID        *string `json:"node_id" validate:"omitempty,uuid"`
	Capability    string  `json:"capability" validate:"required,min=2,max=100"`
	Effect        string  `json:"effect" validate:"required,oneof=allow deny"`
}

type DTO struct {
	ID             string    `json:"id"`
	WorkspaceID    string    `json:"workspace_id"`
	ContextSpaceID string    `json:"context_space_id"`
	PrincipalType  string    `json:"principal_type"`
	PrincipalID    string    `json:"principal_id"`
	SpaceID        *string   `json:"space_id,omitempty"`
	DirectiveID    *string   `json:"directive_id,omitempty"`
	NodeID         *string   `json:"node_id,omitempty"`
	Capability     string    `json:"capability"`
	Effect         string    `json:"effect"`
	CreatedBy      string    `json:"created_by"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

func ptrStr(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func toDTO(g *ContextAccessGrant) DTO {
	return DTO{
		ID:             g.ID.String(),
		WorkspaceID:    g.WorkspaceID.String(),
		ContextSpaceID: g.ContextSpaceID.String(),
		PrincipalType:  g.PrincipalType,
		PrincipalID:    g.PrincipalID.String(),
		SpaceID:        ptrStr(g.SpaceID),
		DirectiveID:    ptrStr(g.DirectiveID),
		NodeID:         ptrStr(g.NodeID),
		Capability:     g.Capability,
		Effect:         g.Effect,
		CreatedBy:      g.CreatedBy.String(),
		CreatedAt:      g.CreatedAt,
		UpdatedAt:      g.UpdatedAt,
	}
}
