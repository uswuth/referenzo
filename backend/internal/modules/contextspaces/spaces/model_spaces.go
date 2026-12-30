package spaces

import (
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/workspaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

// Domain-specific capabilities owned by the spaces submodule and evaluated
// through the global security/authorization service.
const (
	CapSpaceRead    secauthz.Capability = "context_space.read"
	CapSpaceCreate  secauthz.Capability = "context_space.create"
	CapSpaceUpdate  secauthz.Capability = "context_space.update"
	CapSpaceArchive secauthz.Capability = "context_space.archive"
	CapSpaceRestore secauthz.Capability = "context_space.restore"
)

type Status string

const (
	StatusActive   Status = "active"
	StatusArchived Status = "archived"
)

// ContextSpace represents an independent knowledge domain inside a Workspace.
// It is a container that owns exactly one ContextGraph; it is not itself a graph node.
type ContextSpace struct {
	ID                  uuid.UUID            `gorm:"type:uuid;primaryKey"`
	WorkspaceID         uuid.UUID            `gorm:"type:uuid;not null;uniqueIndex:idx_cs_ws_slug,priority:1;index:idx_cs_ws_status_order,priority:1"`
	Workspace           workspaces.Workspace `gorm:"foreignKey:WorkspaceID;references:ID;constraint:OnDelete:CASCADE"`
	GlobalContextNodeID *uuid.UUID           `gorm:"type:uuid"`
	SpaceVersion        int64                `gorm:"not null;default:1"`
	Name                string               `gorm:"type:text;not null"`
	Slug          string               `gorm:"type:text;not null;uniqueIndex:idx_cs_ws_slug,priority:2"`
	Description   string               `gorm:"type:text;not null;default:''"`
	Icon          string               `gorm:"type:text;not null;default:''"`
	Color         string               `gorm:"type:text;not null;default:''"`
	SortOrder     int                  `gorm:"not null;default:0;index:idx_cs_ws_status_order,priority:3"`
	Status        Status               `gorm:"type:text;not null;default:'active';index:idx_cs_ws_status_order,priority:2"`
	CreatedBy     uuid.UUID            `gorm:"type:uuid;not null;index"`
	CreatedByType secid.ActorType      `gorm:"type:text;not null;default:'admin'"`
	CreatedAt     time.Time            `gorm:"not null"`
	UpdatedAt     time.Time            `gorm:"not null"`
	ArchivedAt    *time.Time           `gorm:""`
}

func (ContextSpace) TableName() string { return "context_spaces" }

// ContextGraph is the minimal 1:1 graph container owned by a single ContextSpace.
type ContextGraph struct {
	ID             uuid.UUID    `gorm:"type:uuid;primaryKey"`
	ContextSpaceID uuid.UUID    `gorm:"type:uuid;not null;uniqueIndex"`
	ContextSpace   ContextSpace `gorm:"foreignKey:ContextSpaceID;references:ID;constraint:OnDelete:CASCADE"`
	WorkspaceID    uuid.UUID    `gorm:"type:uuid;not null;index"`
	GraphVersion   int64        `gorm:"not null;default:1"`
	CreatedAt      time.Time    `gorm:"not null"`
	UpdatedAt      time.Time    `gorm:"not null"`
}

func (ContextGraph) TableName() string { return "context_graphs" }

type CreateRequest struct {
	Name        string `json:"name" validate:"required,min=2,max=100"`
	Slug        string `json:"slug" validate:"omitempty,min=2,max=80"`
	Description string `json:"description" validate:"max=1000"`
	Icon        string `json:"icon" validate:"max=64"`
	Color       string `json:"color" validate:"max=64"`
	SortOrder   *int   `json:"sort_order" validate:"omitempty,min=0,max=100000"`
}

type UpdateRequest struct {
	Name        *string `json:"name" validate:"omitempty,min=2,max=100"`
	Slug        *string `json:"slug" validate:"omitempty,min=2,max=80"`
	Description *string `json:"description" validate:"omitempty,max=1000"`
	Icon        *string `json:"icon" validate:"omitempty,max=64"`
	Color       *string `json:"color" validate:"omitempty,max=64"`
	SortOrder   *int    `json:"sort_order" validate:"omitempty,min=0,max=100000"`
}

type GraphDTO struct {
	ID             string    `json:"id"`
	ContextSpaceID string    `json:"context_space_id"`
	WorkspaceID    string    `json:"workspace_id"`
	GraphVersion   int64     `json:"graph_version"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type SetGlobalContextRequest struct {
	GlobalContextNodeID *string `json:"global_context_node_id"`
}

type DTO struct {
	ID                  string          `json:"id"`
	WorkspaceID         string          `json:"workspace_id"`
	GlobalContextNodeID *string         `json:"global_context_node_id,omitempty"`
	SpaceVersion        int64           `json:"space_version"`
	Name                string          `json:"name"`
	Slug                string          `json:"slug"`
	Description         string          `json:"description"`
	Icon                string          `json:"icon"`
	Color               string          `json:"color"`
	SortOrder           int             `json:"sort_order"`
	Status              Status          `json:"status"`
	CreatedBy           string          `json:"created_by"`
	CreatedByType       secid.ActorType `json:"created_by_type"`
	Graph               GraphDTO        `json:"graph"`
	CreatedAt           time.Time       `json:"created_at"`
	UpdatedAt           time.Time       `json:"updated_at"`
	ArchivedAt          *time.Time      `json:"archived_at,omitempty"`
}

func toGraphDTO(g *ContextGraph) GraphDTO {
	return GraphDTO{
		ID:             g.ID.String(),
		ContextSpaceID: g.ContextSpaceID.String(),
		WorkspaceID:    g.WorkspaceID.String(),
		GraphVersion:   g.GraphVersion,
		CreatedAt:      g.CreatedAt,
		UpdatedAt:      g.UpdatedAt,
	}
}

func toDTO(cs *ContextSpace, g *ContextGraph) DTO {
	var globalID *string
	if cs.GlobalContextNodeID != nil {
		s := cs.GlobalContextNodeID.String()
		globalID = &s
	}
	spaceVer := cs.SpaceVersion
	if spaceVer < 1 {
		spaceVer = 1
	}
	dto := DTO{
		ID:                  cs.ID.String(),
		WorkspaceID:         cs.WorkspaceID.String(),
		GlobalContextNodeID: globalID,
		SpaceVersion:        spaceVer,
		Name:                cs.Name,
		Slug:                cs.Slug,
		Description:         cs.Description,
		Icon:                cs.Icon,
		Color:               cs.Color,
		SortOrder:           cs.SortOrder,
		Status:              cs.Status,
		CreatedBy:           cs.CreatedBy.String(),
		CreatedByType:       cs.CreatedByType,
		CreatedAt:           cs.CreatedAt,
		UpdatedAt:           cs.UpdatedAt,
		ArchivedAt:          cs.ArchivedAt,
	}
	if g != nil {
		dto.Graph = toGraphDTO(g)
	}
	return dto
}
