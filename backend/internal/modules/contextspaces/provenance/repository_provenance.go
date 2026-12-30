package provenance

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) Record(ctx context.Context, rec *ContextProvenanceRecord) error {
	return r.DB.WithContext(ctx).Create(rec).Error
}

func (r *Repository) ListByNode(ctx context.Context, spaceID, nodeID uuid.UUID, version *int64) ([]ContextProvenanceRecord, error) {
	q := r.DB.WithContext(ctx).Where("context_space_id = ? AND node_id = ?", spaceID.String(), nodeID.String())
	if version != nil && *version > 0 {
		q = q.Where("node_version = ?", *version)
	}
	var out []ContextProvenanceRecord
	err := q.Order("node_version DESC, created_at DESC").Find(&out).Error
	return out, err
}
