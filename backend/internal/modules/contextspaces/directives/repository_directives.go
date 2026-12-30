package directives

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
)

var (
	ErrNotFound = errors.New("context directive not found")
	ErrArchived = errors.New("context directive is archived")
)

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) CreateWithMasterNode(ctx context.Context, workspaceID uuid.UUID, d *ContextDirective, master *nodes.ContextNode) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var cs spaces.ContextSpace
		if err := tx.Where("id = ? AND workspace_id = ?", d.ContextSpaceID.String(), workspaceID.String()).First(&cs).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return spaces.ErrNotFound
			}
			return err
		}
		if cs.Status == spaces.StatusArchived {
			return spaces.ErrArchived
		}
		if err := spaces.LockGraphTx(tx, d.GraphID); err != nil {
			return err
		}
		// Both rows share deferred FK fk_dir_master_node and fk_node_space_directive.
		if err := tx.Create(d).Error; err != nil {
			return err
		}
		if err := tx.Create(master).Error; err != nil {
			return err
		}
		if err := spaces.BumpGraphVersionTx(tx, d.GraphID, d.CreatedAt); err != nil {
			return err
		}
		if err := spaces.BumpSpaceVersionTx(tx, d.ContextSpaceID, d.CreatedAt); err != nil {
			return err
		}
		if err := nodes.RecordRevisionTx(tx, master, nodes.ChangeLifecycle, "Directive master node created", d.CreatedBy, d.CreatedByType, d.CreatedAt); err != nil {
			return err
		}
		return nodes.RecordInitialProvenanceTx(tx, master, "", "Directive master node created", d.CreatedBy, d.CreatedByType, d.CreatedAt)
	})
}

func (r *Repository) FindByID(ctx context.Context, spaceID, directiveID uuid.UUID) (*ContextDirective, error) {
	var d ContextDirective
	err := r.DB.WithContext(ctx).Where("id = ? AND context_space_id = ?", directiveID.String(), spaceID.String()).First(&d).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &d, nil
}

func (r *Repository) List(ctx context.Context, spaceID uuid.UUID, includeArchived bool) ([]ContextDirective, error) {
	q := r.DB.WithContext(ctx).Where("context_space_id = ?", spaceID.String())
	if !includeArchived {
		q = q.Where("status = ?", spaces.StatusActive)
	}
	var out []ContextDirective
	err := q.Order("sort_order ASC, created_at ASC").Find(&out).Error
	return out, err
}

func (r *Repository) Update(ctx context.Context, spaceID, directiveID uuid.UUID, fields map[string]any, now time.Time) (*ContextDirective, error) {
	var updated ContextDirective
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := nodes.CheckSpaceActiveTx(tx, spaceID); err != nil {
			return err
		}
		var current ContextDirective
		if err := tx.Where("id = ? AND context_space_id = ?", directiveID.String(), spaceID.String()).First(&current).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if current.Status == spaces.StatusArchived {
			return ErrArchived
		}
		if err := spaces.LockGraphTx(tx, current.GraphID); err != nil {
			return err
		}
		fields["directive_version"] = gorm.Expr("directive_version + 1")
		fields["updated_at"] = now
		if err := tx.Model(&ContextDirective{}).Where("id = ?", directiveID.String()).Updates(fields).Error; err != nil {
			return err
		}
		if err := spaces.BumpSpaceVersionTx(tx, spaceID, now); err != nil {
			return err
		}
		return tx.Where("id = ?", directiveID.String()).First(&updated).Error
	})
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (r *Repository) SetStatus(ctx context.Context, spaceID, directiveID uuid.UUID, status spaces.Status, now time.Time) (*ContextDirective, error) {
	var updated ContextDirective
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := nodes.CheckSpaceActiveTx(tx, spaceID); err != nil {
			return err
		}
		var current ContextDirective
		if err := tx.Where("id = ? AND context_space_id = ?", directiveID.String(), spaceID.String()).First(&current).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := spaces.LockGraphTx(tx, current.GraphID); err != nil {
			return err
		}
		var archivedAt any
		if status == spaces.StatusArchived {
			archivedAt = now
		}
		if err := tx.Model(&ContextDirective{}).Where("id = ?", directiveID.String()).Updates(map[string]any{
			"status":            status,
			"archived_at":       archivedAt,
			"directive_version": gorm.Expr("directive_version + 1"),
			"updated_at":        now,
		}).Error; err != nil {
			return err
		}
		// Effective archival: do NOT rewrite descendant node status rows.
		if err := spaces.BumpSpaceVersionTx(tx, spaceID, now); err != nil {
			return err
		}
		return tx.Where("id = ?", directiveID.String()).First(&updated).Error
	})
	if err != nil {
		return nil, err
	}
	return &updated, nil
}
