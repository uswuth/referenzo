package profiles

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/shared"
)

var ErrProfileNotFound = errors.New("profile not found")

type ProfileRepositoryInterface interface {
	CreateDefault(ctx context.Context, profile *UserProfile) error
	FindByUserID(ctx context.Context, userID uuid.UUID) (*UserProfile, error)
	FindByUsername(ctx context.Context, username string) (*UserProfile, error)
	UpdateProfile(ctx context.Context, profile *UserProfile) error
	FindAddressByUserID(ctx context.Context, userID uuid.UUID) (*UserAddress, error)
	UpsertAddress(ctx context.Context, addr *UserAddress) error
}

type ProfileRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *ProfileRepository) CreateDefault(ctx context.Context, profile *UserProfile) error {
	return r.DB.WithContext(ctx).Create(profile).Error
}

func (r *ProfileRepository) FindByUserID(ctx context.Context, userID uuid.UUID) (*UserProfile, error) {
	var profile UserProfile
	if err := r.DB.WithContext(ctx).First(&profile, "user_id = ?", userID.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProfileNotFound
		}
		return nil, err
	}
	return &profile, nil
}

func (r *ProfileRepository) FindByUsername(ctx context.Context, username string) (*UserProfile, error) {
	var profile UserProfile
	if err := r.DB.WithContext(ctx).First(&profile, "username = ?", username).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProfileNotFound
		}
		return nil, err
	}
	return &profile, nil
}

func (r *ProfileRepository) UpdateProfile(ctx context.Context, profile *UserProfile) error {
	res := r.DB.WithContext(ctx).Model(&UserProfile{}).Where("user_id = ?", profile.UserID.String()).Updates(map[string]any{
		"full_name":     profile.FullName,
		"display_name":  profile.DisplayName,
		"username":      profile.Username,
		"phone_number":  profile.PhoneNumber,
		"profile_image": profile.ProfileImage,
		"updated_at":    profile.UpdatedAt,
	})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrProfileNotFound
	}
	return nil
}

func (r *ProfileRepository) FindAddressByUserID(ctx context.Context, userID uuid.UUID) (*UserAddress, error) {
	var addr UserAddress
	res := r.DB.WithContext(ctx).Where("user_id = ?", userID.String()).Limit(1).Find(&addr)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, nil
	}
	return &addr, nil
}

func (r *ProfileRepository) UpsertAddress(ctx context.Context, addr *UserAddress) error {
	existing, err := r.FindAddressByUserID(ctx, addr.UserID)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	if existing == nil {
		addr.ID = shared.NewID()
		addr.CreatedAt = now
		addr.UpdatedAt = now
		return r.DB.WithContext(ctx).Create(addr).Error
	}
	return r.DB.WithContext(ctx).Model(&UserAddress{}).Where("id = ?", existing.ID.String()).Updates(map[string]any{
		"country_id":  addr.CountryID,
		"state_id":    addr.StateID,
		"city_id":     addr.CityID,
		"postal_code": addr.PostalCode,
		"street_line": addr.StreetLine,
		"updated_at":  now,
	}).Error
}
