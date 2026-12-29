package assets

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
	ErrNotFound   = errors.New("asset not found")
	ErrAssetInUse = errors.New("asset is referenced by one or more nodes")
	ErrArchived   = errors.New("asset is archived")
)

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) Create(ctx context.Context, a *ContextAsset) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := nodes.CheckSpaceActiveTx(tx, a.ContextSpaceID); err != nil {
			return err
		}
		return tx.Create(a).Error
	})
}

func (r *Repository) List(ctx context.Context, spaceID uuid.UUID, includeArchived bool) ([]ContextAsset, error) {
	q := r.DB.WithContext(ctx).Where("context_space_id = ?", spaceID.String())
	if !includeArchived {
		q = q.Where("status = ?", spaces.StatusActive)
	}
	var out []ContextAsset
	err := q.Order("created_at DESC").Find(&out).Error
	return out, err
}

func (r *Repository) FindByID(ctx context.Context, spaceID, assetID uuid.UUID) (*ContextAsset, error) {
	var a ContextAsset
	err := r.DB.WithContext(ctx).Where("id = ? AND context_space_id = ?", assetID.String(), spaceID.String()).First(&a).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &a, nil
}

func (r *Repository) SetStatus(ctx context.Context, spaceID, assetID uuid.UUID, status spaces.Status, now time.Time) (*ContextAsset, error) {
	var updated ContextAsset
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := nodes.CheckSpaceActiveTx(tx, spaceID); err != nil {
			return err
		}
		var current ContextAsset
		if err := tx.Where("id = ? AND context_space_id = ?", assetID.String(), spaceID.String()).First(&current).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		var archivedAt any
		if status == spaces.StatusArchived {
			archivedAt = now
		}
		if err := tx.Model(&ContextAsset{}).Where("id = ?", assetID.String()).Updates(map[string]any{
			"status":        status,
			"archived_at":   archivedAt,
			"asset_version": gorm.Expr("asset_version + 1"),
			"updated_at":    now,
		}).Error; err != nil {
			return err
		}
		return tx.Where("id = ?", assetID.String()).First(&updated).Error
	})
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (r *Repository) HardDelete(ctx context.Context, spaceID, assetID uuid.UUID) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&ContextAssetReference{}).Where("context_space_id = ? AND asset_id = ?", spaceID.String(), assetID.String()).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return ErrAssetInUse
		}
		res := tx.Where("id = ? AND context_space_id = ?", assetID.String(), spaceID.String()).Delete(&ContextAsset{})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrNotFound
		}
		return nil
	})
}
