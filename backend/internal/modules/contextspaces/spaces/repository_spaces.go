package spaces

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var ErrNotFound = errors.New("context space not found")

type RepositoryInterface interface {
	CreateWithGraph(ctx context.Context, cs *ContextSpace, g *ContextGraph) error
	FindByID(ctx context.Context, workspaceID, spaceID uuid.UUID) (*ContextSpace, *ContextGraph, error)
	FindBySlug(ctx context.Context, workspaceID uuid.UUID, slug string) (*ContextSpace, error)
	ListByWorkspace(ctx context.Context, workspaceID uuid.UUID, includeArchived bool) ([]ContextSpace, map[uuid.UUID]*ContextGraph, error)
	Update(ctx context.Context, workspaceID, spaceID uuid.UUID, fields map[string]any) (*ContextSpace, *ContextGraph, error)
	Archive(ctx context.Context, workspaceID, spaceID uuid.UUID, now time.Time) (*ContextSpace, *ContextGraph, error)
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
	res := r.DB.WithContext(ctx).
		Model(&ContextSpace{}).
		Where("id = ? AND workspace_id = ?", spaceID.String(), workspaceID.String()).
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
			"status":      StatusArchived,
			"archived_at": now,
			"updated_at":  now,
		})
	if res.Error != nil {
		return nil, nil, res.Error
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

// BumpGraphVersionTx atomically increments a graph's version inside an active transaction.
func BumpGraphVersionTx(tx *gorm.DB, graphID uuid.UUID, now time.Time) error {
	return tx.Model(&ContextGraph{}).
		Where("id = ?", graphID.String()).
		Updates(map[string]any{
			"graph_version": gorm.Expr("graph_version + 1"),
			"updated_at":    now,
		}).Error
}
