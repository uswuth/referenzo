package assets

import (
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

const (
	CapAssetRead    secauthz.Capability = "asset.read"
	CapAssetCreate  secauthz.Capability = "asset.create"
	CapAssetUpdate  secauthz.Capability = "asset.update"
	CapAssetArchive secauthz.Capability = "asset.archive"
	CapAssetRestore secauthz.Capability = "asset.restore"
	CapAssetDelete  secauthz.Capability = "asset.delete"
)

type ContextAsset struct {
	ID             uuid.UUID       `gorm:"type:uuid;primaryKey"`
	ContextSpaceID uuid.UUID       `gorm:"type:uuid;not null"`
	StorageKey     string          `gorm:"type:text;not null;unique"`
	FileName       string          `gorm:"type:text;not null"`
	MimeType       string          `gorm:"type:text;not null"`
	ByteSize       int64           `gorm:"not null"`
	SHA256Checksum string          `gorm:"column:sha256_checksum;type:text;not null"`
	AssetVersion   int64           `gorm:"not null;default:1"`
	Status         spaces.Status   `gorm:"type:text;not null;default:'active'"`
	CreatedBy      uuid.UUID       `gorm:"type:uuid;not null"`
	CreatedByType  secid.ActorType `gorm:"type:text;not null"`
	CreatedAt      time.Time       `gorm:"not null"`
	UpdatedAt      time.Time       `gorm:"not null"`
	ArchivedAt     *time.Time      `gorm:""`
}

func (ContextAsset) TableName() string { return "context_assets" }

type ContextAssetReference struct {
	ContextSpaceID uuid.UUID `gorm:"type:uuid;not null"`
	AssetID        uuid.UUID `gorm:"type:uuid;primaryKey"`
	NodeID         uuid.UUID `gorm:"type:uuid;primaryKey"`
	ComponentID    uuid.UUID `gorm:"type:uuid;primaryKey"`
	CreatedAt      time.Time `gorm:"not null"`
}

func (ContextAssetReference) TableName() string { return "context_asset_references" }

type CreateRequest struct {
	StorageKey     string `json:"storage_key" validate:"required,min=3,max=512"`
	FileName       string `json:"file_name" validate:"required,min=1,max=255"`
	MimeType       string `json:"mime_type" validate:"required,min=3,max=128"`
	ByteSize       int64  `json:"byte_size" validate:"min=0"`
	SHA256Checksum string `json:"sha256_checksum" validate:"required,len=64"`
}

type DTO struct {
	ID             string          `json:"id"`
	ContextSpaceID string          `json:"context_space_id"`
	StorageKey     string          `json:"storage_key"`
	FileName       string          `json:"file_name"`
	MimeType       string          `json:"mime_type"`
	ByteSize       int64           `json:"byte_size"`
	SHA256Checksum string          `json:"sha256_checksum"`
	AssetVersion   int64           `json:"asset_version"`
	Status         spaces.Status   `json:"status"`
	CreatedBy      string          `json:"created_by"`
	CreatedByType  secid.ActorType `json:"created_by_type"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`
	ArchivedAt     *time.Time      `json:"archived_at,omitempty"`
}

func toDTO(a *ContextAsset) DTO {
	return DTO{
		ID:             a.ID.String(),
		ContextSpaceID: a.ContextSpaceID.String(),
		StorageKey:     a.StorageKey,
		FileName:       a.FileName,
		MimeType:       a.MimeType,
		ByteSize:       a.ByteSize,
		SHA256Checksum: a.SHA256Checksum,
		AssetVersion:   a.AssetVersion,
		Status:         a.Status,
		CreatedBy:      a.CreatedBy.String(),
		CreatedByType:  a.CreatedByType,
		CreatedAt:      a.CreatedAt,
		UpdatedAt:      a.UpdatedAt,
		ArchivedAt:     a.ArchivedAt,
	}
}
