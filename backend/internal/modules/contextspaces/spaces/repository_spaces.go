package spaces

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var (
	ErrNotFound = errors.New("context space not found")
	ErrArchived = errors.New("context space is archived")
)

type RepositoryInterface interface {
	CreateWithGraph(ctx context.Context, cs *ContextSpace, g *ContextGraph) error
	FindByID(ctx context.Context, workspaceID, spaceID uuid.UUID) (*ContextSpace, *ContextGraph, error)
	FindBySlug(ctx context.Context, workspaceID uuid.UUID, slug string) (*ContextSpace, error)
	ListByWorkspace(ctx context.Context, workspaceID uuid.UUID, includeArchived bool) ([]ContextSpace, map[uuid.UUID]*ContextGraph, error)
	Update(ctx context.Context, workspaceID, spaceID uuid.UUID, fields map[string]any) (*ContextSpace, *ContextGraph, error)
	Archive(ctx context.Context, workspaceID, spaceID uuid.UUID, now time.Time) (*ContextSpace, *ContextGraph, error)
	Restore(ctx context.Context, workspaceID, spaceID uuid.UUID, now time.Time) (*ContextSpace, *ContextGraph, error)
	SetGlobalContext(ctx context.Context, workspaceID, spaceID uuid.UUID, nodeID *uuid.UUID, now time.Time) (*ContextSpace, *ContextGraph, error)
	FindGraphBySpaceID(ctx context.Context, spaceID uuid.UUID) (*ContextGraph, error)
	CountGraphsBySpaceID(ctx context.Context, spaceID uuid.UUID) (int64, error)
}

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) CreateWithGraph(ctx context.Context, cs *ContextSpace, g *ContextGraph) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(cs).Error; err != nil {
			return err
		}
		return tx.Create(g).Error
	})
}

func (r *Repository) FindByID(ctx context.Context, workspaceID, spaceID uuid.UUID) (*ContextSpace, *ContextGraph, error) {
	var cs ContextSpace
	err := r.DB.WithContext(ctx).
		Where("id = ? AND workspace_id = ?", spaceID.String(), workspaceID.String()).
		First(&cs).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrNotFound
		}
		return nil, nil, err
	}

	var g ContextGraph
	if err := r.DB.WithContext(ctx).
		Where("context_space_id = ? AND workspace_id = ?", spaceID.String(), workspaceID.String()).
		First(&g).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &cs, nil, nil
		}
		return nil, nil, err
	}
	return &cs, &g, nil
}

func (r *Repository) FindBySlug(ctx context.Context, workspaceID uuid.UUID, slug string) (*ContextSpace, error) {
	var cs ContextSpace
	err := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND slug = ?", workspaceID.String(), slug).
		First(&cs).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &cs, nil
}

func (r *Repository) ListByWorkspace(ctx context.Context, workspaceID uuid.UUID, includeArchived bool) ([]ContextSpace, map[uuid.UUID]*ContextGraph, error) {
	query := r.DB.WithContext(ctx).Where("workspace_id = ?", workspaceID.String())
	if !includeArchived {
		query = query.Where("status = ?", StatusActive)
	}

	spaces := make([]ContextSpace, 0)
	if err := query.Order("sort_order ASC, created_at ASC").Find(&spaces).Error; err != nil {
		return nil, nil, err
	}

	graphs := make(map[uuid.UUID]*ContextGraph, len(spaces))
	if len(spaces) == 0 {
		return spaces, graphs, nil
	}

	spaceIDs := make([]string, 0, len(spaces))
	for _, cs := range spaces {
		spaceIDs = append(spaceIDs, cs.ID.String())
	}

	var graphRows []ContextGraph
	if err := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND context_space_id IN ?", workspaceID.String(), spaceIDs).
		Find(&graphRows).Error; err != nil {
		return nil, nil, err
	}
	for i := range graphRows {
		g := graphRows[i]
		graphs[g.ContextSpaceID] = &g
	}
	return spaces, graphs, nil
}

// Update modifies only the explicitly requested metadata columns and never
// overwrites lifecycle fields such as status or archived_at.
func (r *Repository) Update(ctx context.Context, workspaceID, spaceID uuid.UUID, fields map[string]any) (*ContextSpace, *ContextGraph, error) {
	if len(fields) == 0 {
		return r.FindByID(ctx, workspaceID, spaceID)
	}
	fields["space_version"] = gorm.Expr("space_version + 1")
	res := r.DB.WithContext(ctx).
		Model(&ContextSpace{}).
		Where("id = ? AND workspace_id = ? AND status = ?", spaceID.String(), workspaceID.String(), StatusActive).
		Updates(fields)
	if res.Error != nil {
		return nil, nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, nil, ErrNotFound
	}
	return r.FindByID(ctx, workspaceID, spaceID)
}

func (r *Repository) Archive(ctx context.Context, workspaceID, spaceID uuid.UUID, now time.Time) (*ContextSpace, *ContextGraph, error) {
	res := r.DB.WithContext(ctx).
		Model(&ContextSpace{}).
		Where("id = ? AND workspace_id = ? AND status != ?", spaceID.String(), workspaceID.String(), StatusArchived).
		Updates(map[string]any{
			"status":        StatusArchived,
			"archived_at":   now,
			"space_version": gorm.Expr("space_version + 1"),
			"updated_at":    now,
		})
	if res.Error != nil {
		return nil, nil, res.Error
	}
	return r.FindByID(ctx, workspaceID, spaceID)
}

func (r *Repository) Restore(ctx context.Context, workspaceID, spaceID uuid.UUID, now time.Time) (*ContextSpace, *ContextGraph, error) {
	res := r.DB.WithContext(ctx).
		Model(&ContextSpace{}).
		Where("id = ? AND workspace_id = ? AND status = ?", spaceID.String(), workspaceID.String(), StatusArchived).
		Updates(map[string]any{
			"status":        StatusActive,
			"archived_at":   nil,
			"space_version": gorm.Expr("space_version + 1"),
			"updated_at":    now,
		})
	if res.Error != nil {
		return nil, nil, res.Error
	}
	return r.FindByID(ctx, workspaceID, spaceID)
}

func (r *Repository) SetGlobalContext(ctx context.Context, workspaceID, spaceID uuid.UUID, nodeID *uuid.UUID, now time.Time) (*ContextSpace, *ContextGraph, error) {
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var cs ContextSpace
		if err := tx.Where("id = ? AND workspace_id = ?", spaceID.String(), workspaceID.String()).First(&cs).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if cs.Status == StatusArchived {
			return ErrArchived
		}
		if nodeID != nil {
			var row struct {
				ParentID     *uuid.UUID
				IsMasterNode bool
				Status       string
			}
			if err := tx.Table("context_nodes").
				Select("parent_id, is_master_node, status").
				Where("id = ? AND context_space_id = ?", nodeID.String(), spaceID.String()).
				Take(&row).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return errors.New("global context node not found in this context space")
				}
				return err
			}
			if row.Status == string(StatusArchived) {
				return errors.New("global context node is archived")
			}
			if row.ParentID != nil || row.IsMasterNode {
				return errors.New("global context node must be a non-master root node")
			}
		}
		var val any
		if nodeID != nil {
			val = nodeID.String()
		}
		return tx.Model(&ContextSpace{}).
			Where("id = ? AND workspace_id = ?", spaceID.String(), workspaceID.String()).
			Updates(map[string]any{
				"global_context_node_id": val,
				"space_version":          gorm.Expr("space_version + 1"),
				"updated_at":             now,
			}).Error
	})
	if err != nil {
		return nil, nil, err
	}
	return r.FindByID(ctx, workspaceID, spaceID)
}

func (r *Repository) FindGraphBySpaceID(ctx context.Context, spaceID uuid.UUID) (*ContextGraph, error) {
	var g ContextGraph
	if err := r.DB.WithContext(ctx).Where("context_space_id = ?", spaceID.String()).First(&g).Error; err != nil {
		return nil, err
	}
	return &g, nil
}

func (r *Repository) CountGraphsBySpaceID(ctx context.Context, spaceID uuid.UUID) (int64, error) {
	var count int64
	err := r.DB.WithContext(ctx).Model(&ContextGraph{}).Where("context_space_id = ?", spaceID.String()).Count(&count).Error
	return count, err
}

// LockGraphTx acquires the canonical graph-level row lock first inside any
// mutating transaction touching nodes, directives, relationships, revisions,
// verification records, or proposal approvals.
func LockGraphTx(tx *gorm.DB, graphID uuid.UUID) error {
	var id string
	if err := tx.Raw("SELECT id FROM context_graphs WHERE id = ? FOR UPDATE", graphID.String()).Scan(&id).Error; err != nil {
		return err
	}
	if id == "" {
		return ErrNotFound
	}
	return nil
}

// BumpGraphVersionTx atomically increments a graph's version inside an active transaction.
func BumpGraphVersionTx(tx *gorm.DB, graphID uuid.UUID, now time.Time) error {
	return tx.Model(&ContextGraph{}).
		Where("id = ?", graphID.String()).
		Updates(map[string]any{
			"graph_version": gorm.Expr("graph_version + 1"),
			"updated_at":    now,
		}).Error
}

// BumpSpaceVersionTx atomically increments a context space's version inside an active transaction.
func BumpSpaceVersionTx(tx *gorm.DB, spaceID uuid.UUID, now time.Time) error {
	return tx.Model(&ContextSpace{}).
		Where("id = ?", spaceID.String()).
		Updates(map[string]any{
			"space_version": gorm.Expr("space_version + 1"),
			"updated_at":    now,
		}).Error
}
