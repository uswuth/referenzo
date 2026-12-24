package nodes

import (
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

// Domain-specific capabilities owned by the nodes submodule and evaluated
// through the global security/authorization service.
const (
	CapCanvasRead       secauthz.Capability = "canvas.read"
	CapCanvasEdit       secauthz.Capability = "canvas.edit"
	CapCanvasNodeCreate secauthz.Capability = "canvas.node.create"
	CapCanvasNodeUpdate secauthz.Capability = "canvas.node.update"
	CapCanvasNodeDelete secauthz.Capability = "canvas.node.delete"
	CapCanvasNodeMove   secauthz.Capability = "canvas.node.move"
)

type NodeType string

const (
	NodeTypeRequirement   NodeType = "requirement"
	NodeTypeDocumentation NodeType = "documentation"
	NodeTypeDesign        NodeType = "design"
	NodeTypeRule          NodeType = "rule"
	NodeTypeReference     NodeType = "reference"
	NodeTypeFeature       NodeType = "feature"
)

var allowedNodeTypes = map[NodeType]struct{}{
	NodeTypeRequirement:   {},
	NodeTypeDocumentation: {},
	NodeTypeDesign:        {},
	NodeTypeRule:          {},
	NodeTypeReference:     {},
	NodeTypeFeature:       {},
}

func IsValidNodeType(nt NodeType) bool {
	_, ok := allowedNodeTypes[nt]
	return ok
}

const (
	DefaultMaxDepth  = 32
	DefaultPageLimit = 100
	MaxPageLimit     = 500
)

// ContextNode represents a single hierarchical knowledge item inside one ContextGraph.
// Materialized paths use immutable UUID segments (/<rootID>/<childID>/<nodeID>) so
// renaming or editing a node's slug never requires rewriting descendant paths.
type ContextNode struct {
	ID             uuid.UUID           `gorm:"type:text;primaryKey"`
	GraphID        uuid.UUID           `gorm:"type:text;not null;uniqueIndex:idx_node_graph_slug,priority:1;index:idx_node_graph_parent_order,priority:1;index:idx_node_space_graph,priority:2;index:idx_node_graph_path,priority:1;index:idx_node_graph_status,priority:1;index:idx_node_graph_type,priority:1"`
	Graph          spaces.ContextGraph `gorm:"foreignKey:GraphID;references:ID;constraint:OnDelete:CASCADE"`
	ContextSpaceID uuid.UUID           `gorm:"type:text;not null;index:idx_node_space_graph,priority:1"`
	ContextSpace   spaces.ContextSpace `gorm:"foreignKey:ContextSpaceID;references:ID;constraint:OnDelete:CASCADE"`
	ParentID       *uuid.UUID          `gorm:"type:text;index:idx_node_graph_parent_order,priority:2"`
	NodeType       NodeType            `gorm:"type:text;not null;index:idx_node_graph_type,priority:2"`
	Name           string              `gorm:"type:text;not null"`
	Slug           string              `gorm:"type:text;not null;uniqueIndex:idx_node_graph_slug,priority:2"`
	Description    string              `gorm:"type:text;not null;default:''"`
	PositionX      float64             `gorm:"not null;default:0"`
	PositionY      float64             `gorm:"not null;default:0"`
	Width          *float64            `gorm:""`
	Height         *float64            `gorm:""`
	SortOrder      int                 `gorm:"not null;default:0;index:idx_node_graph_parent_order,priority:3"`
	Depth          int                 `gorm:"not null;default:0"`
	Path           string              `gorm:"type:text;not null;index:idx_node_graph_path,priority:2"`
	Metadata       shared.JSONMap      `gorm:"not null;default:'{}'"`
	Status         spaces.Status       `gorm:"type:text;not null;default:'active';index:idx_node_graph_status,priority:2"`
	CreatedBy      uuid.UUID           `gorm:"type:text;not null;index"`
	CreatedByType  secid.ActorType     `gorm:"type:text;not null;default:'admin'"`
	CreatedAt      time.Time           `gorm:"not null"`
	UpdatedAt      time.Time           `gorm:"not null"`
	ArchivedAt     *time.Time          `gorm:""`
}

func (ContextNode) TableName() string { return "context_nodes" }

type CreateRequest struct {
	NodeType    NodeType       `json:"node_type" validate:"required"`
	Name        string         `json:"name" validate:"required,min=1,max=160"`
	Slug        string         `json:"slug" validate:"omitempty,min=2,max=100"`
	Description string         `json:"description" validate:"max=4000"`
	PositionX   *float64       `json:"position_x"`
	PositionY   *float64       `json:"position_y"`
	Width       *float64       `json:"width" validate:"omitempty,gt=0"`
	Height      *float64       `json:"height" validate:"omitempty,gt=0"`
	SortOrder   *int           `json:"sort_order" validate:"omitempty,min=0,max=100000"`
	Metadata    shared.JSONMap `json:"metadata"`
}

type UpdateRequest struct {
	NodeType    *NodeType      `json:"node_type"`
	Name        *string        `json:"name" validate:"omitempty,min=1,max=160"`
	Slug        *string        `json:"slug" validate:"omitempty,min=2,max=100"`
	Description *string        `json:"description" validate:"omitempty,max=4000"`
	PositionX   *float64       `json:"position_x"`
	PositionY   *float64       `json:"position_y"`
	Width       *float64       `json:"width" validate:"omitempty,gt=0"`
	Height      *float64       `json:"height" validate:"omitempty,gt=0"`
	SortOrder   *int           `json:"sort_order" validate:"omitempty,min=0,max=100000"`
	Metadata    shared.JSONMap `json:"metadata"`
}

type MoveRequest struct {
	ParentID  *string `json:"parent_id"`
	SortOrder *int    `json:"sort_order" validate:"omitempty,min=0,max=100000"`
}

type PositionItem struct {
	ID        string   `json:"id" validate:"required,uuid"`
	PositionX float64  `json:"position_x"`
	PositionY float64  `json:"position_y"`
	Width     *float64 `json:"width" validate:"omitempty,gt=0"`
	Height    *float64 `json:"height" validate:"omitempty,gt=0"`
}

type BulkUpdatePositionsRequest struct {
	Nodes []PositionItem `json:"nodes" validate:"required,min=1,max=500,dive"`
}

type ListQuery struct {
	ParentID        *uuid.UUID
	RootsOnly       bool
	NodeType        *NodeType
	IncludeArchived bool
	Limit           int
	Offset          int
}

type DTO struct {
	ID             string          `json:"id"`
	GraphID        string          `json:"graph_id"`
	ContextSpaceID string          `json:"context_space_id"`
	ParentID       *string         `json:"parent_id"`
	NodeType       NodeType        `json:"node_type"`
	Name           string          `json:"name"`
	Slug           string          `json:"slug"`
	Description    string          `json:"description"`
	PositionX      float64         `json:"position_x"`
	PositionY      float64         `json:"position_y"`
	Width          *float64        `json:"width,omitempty"`
	Height         *float64        `json:"height,omitempty"`
	SortOrder      int             `json:"sort_order"`
	Depth          int             `json:"depth"`
	Path           string          `json:"path"`
	Metadata       shared.JSONMap  `json:"metadata"`
	Status         spaces.Status   `json:"status"`
	CreatedBy      string          `json:"created_by"`
	CreatedByType  secid.ActorType `json:"created_by_type"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`
	ArchivedAt     *time.Time      `json:"archived_at,omitempty"`
}

type BulkPositionsResultDTO struct {
	UpdatedCount int `json:"updated_count"`
	SkippedCount int `json:"skipped_count"`
}

type PageDTO struct {
	Items  []DTO `json:"items"`
	Total  int64 `json:"total"`
	Limit  int   `json:"limit"`
	Offset int   `json:"offset"`
}

func toDTO(n *ContextNode) DTO {
	var parentID *string
	if n.ParentID != nil {
		s := n.ParentID.String()
		parentID = &s
	}
	meta := n.Metadata
	if meta == nil {
		meta = shared.JSONMap{}
	}
	return DTO{
		ID:             n.ID.String(),
		GraphID:        n.GraphID.String(),
		ContextSpaceID: n.ContextSpaceID.String(),
		ParentID:       parentID,
		NodeType:       n.NodeType,
		Name:           n.Name,
		Slug:           n.Slug,
		Description:    n.Description,
		PositionX:      n.PositionX,
		PositionY:      n.PositionY,
		Width:          n.Width,
		Height:         n.Height,
		SortOrder:      n.SortOrder,
		Depth:          n.Depth,
		Path:           n.Path,
		Metadata:       meta,
		Status:         n.Status,
		CreatedBy:      n.CreatedBy.String(),
		CreatedByType:  n.CreatedByType,
		CreatedAt:      n.CreatedAt,
		UpdatedAt:      n.UpdatedAt,
		ArchivedAt:     n.ArchivedAt,
	}
}
