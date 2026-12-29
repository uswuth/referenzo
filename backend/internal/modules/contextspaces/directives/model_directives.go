package directives

import (
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

const (
	CapDirectiveCreate secauthz.Capability = "directive.create"
	CapDirectiveUpdate secauthz.Capability = "directive.update"
)

type ContextDirective struct {
	ID                    uuid.UUID       `gorm:"type:uuid;primaryKey"`
	ContextSpaceID        uuid.UUID       `gorm:"type:uuid;not null"`
	GraphID               uuid.UUID       `gorm:"type:uuid;not null"`
	MasterNodeID          uuid.UUID       `gorm:"type:uuid;not null"`
	MasterNodeIsMaster    bool            `gorm:"not null;default:true"`
	Name                  string          `gorm:"type:text;not null"`
	Slug                  string          `gorm:"type:text;not null"`
	Description           string          `gorm:"type:text;not null;default:''"`
	Icon                  string          `gorm:"type:text;not null;default:''"`
	Color                 string          `gorm:"type:text;not null;default:''"`
	DefaultRetrievalScope string          `gorm:"type:text;not null;default:'branch'"`
	InheritGlobalRules    bool            `gorm:"not null;default:true"`
	SortOrder             int             `gorm:"not null;default:0"`
	DirectiveVersion      int64           `gorm:"not null;default:1"`
	Status                spaces.Status   `gorm:"type:text;not null;default:'active'"`
	CreatedBy             uuid.UUID       `gorm:"type:uuid;not null"`
	CreatedByType         secid.ActorType `gorm:"type:text;not null"`
	CreatedAt             time.Time       `gorm:"not null"`
	UpdatedAt             time.Time       `gorm:"not null"`
	ArchivedAt            *time.Time      `gorm:""`
}

func (ContextDirective) TableName() string { return "context_directives" }

type CreateRequest struct {
	Name                  string `json:"name" validate:"required,min=2,max=120"`
	Slug                  string `json:"slug" validate:"omitempty,min=2,max=80"`
	Description           string `json:"description" validate:"max=1000"`
	Icon                  string `json:"icon" validate:"max=64"`
	Color                 string `json:"color" validate:"max=64"`
	DefaultRetrievalScope string `json:"default_retrieval_scope" validate:"omitempty,oneof=master_only branch with_relations"`
	InheritGlobalRules    *bool  `json:"inherit_global_rules"`
	SortOrder             *int   `json:"sort_order" validate:"omitempty,min=0,max=100000"`
}

type UpdateRequest struct {
	Name                  *string `json:"name" validate:"omitempty,min=2,max=120"`
	Slug                  *string `json:"slug" validate:"omitempty,min=2,max=80"`
	Description           *string `json:"description" validate:"omitempty,max=1000"`
	Icon                  *string `json:"icon" validate:"omitempty,max=64"`
	Color                 *string `json:"color" validate:"omitempty,max=64"`
	DefaultRetrievalScope *string `json:"default_retrieval_scope" validate:"omitempty,oneof=master_only branch with_relations"`
	InheritGlobalRules    *bool   `json:"inherit_global_rules"`
	SortOrder             *int    `json:"sort_order" validate:"omitempty,min=0,max=100000"`
}

type DTO struct {
	ID                    string          `json:"id"`
	ContextSpaceID        string          `json:"context_space_id"`
	GraphID               string          `json:"graph_id"`
	MasterNodeID          string          `json:"master_node_id"`
	Name                  string          `json:"name"`
	Slug                  string          `json:"slug"`
	Description           string          `json:"description"`
	Icon                  string          `json:"icon"`
	Color                 string          `json:"color"`
	DefaultRetrievalScope string          `json:"default_retrieval_scope"`
	InheritGlobalRules    bool            `json:"inherit_global_rules"`
	SortOrder             int             `json:"sort_order"`
	DirectiveVersion      int64           `json:"directive_version"`
	Status                spaces.Status   `json:"status"`
	CreatedBy             string          `json:"created_by"`
	CreatedByType         secid.ActorType `json:"created_by_type"`
	CreatedAt             time.Time       `json:"created_at"`
	UpdatedAt             time.Time       `json:"updated_at"`
	ArchivedAt            *time.Time      `json:"archived_at,omitempty"`
}

func toDTO(d *ContextDirective) DTO {
	return DTO{
		ID:                    d.ID.String(),
		ContextSpaceID:        d.ContextSpaceID.String(),
		GraphID:               d.GraphID.String(),
		MasterNodeID:          d.MasterNodeID.String(),
		Name:                  d.Name,
		Slug:                  d.Slug,
		Description:           d.Description,
		Icon:                  d.Icon,
		Color:                 d.Color,
		DefaultRetrievalScope: d.DefaultRetrievalScope,
		InheritGlobalRules:    d.InheritGlobalRules,
		SortOrder:             d.SortOrder,
		DirectiveVersion:      d.DirectiveVersion,
		Status:                d.Status,
		CreatedBy:             d.CreatedBy.String(),
		CreatedByType:         d.CreatedByType,
		CreatedAt:             d.CreatedAt,
		UpdatedAt:             d.UpdatedAt,
		ArchivedAt:            d.ArchivedAt,
	}
}
