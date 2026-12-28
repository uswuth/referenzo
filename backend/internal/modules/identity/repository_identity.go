package identity

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/shared"
)

var (
	ErrUserNotFound  = errors.New("user not found")
	ErrEmailNotFound = errors.New("email not found")
	ErrTokenNotFound = errors.New("token not found")
)

type IdentityRepositoryInterface interface {
	CreateAccount(ctx context.Context, user *User, cred *UserCredential, email *UserEmail, verif *EmailVerification) error
	FindUserByID(ctx context.Context, id uuid.UUID) (*User, error)
	FindUserByEmail(ctx context.Context, email string) (*User, *UserEmail, error)
	FindCredentialByUserID(ctx context.Context, userID uuid.UUID) (*UserCredential, error)
	UpdateCredential(ctx context.Context, cred *UserCredential) error
	IncrementFailedAttempt(ctx context.Context, userID uuid.UUID, maxAttempts int, lockUntil, now time.Time) error
	ResetFailedAttempts(ctx context.Context, userID uuid.UUID, now time.Time) error
	UpdateUserStatus(ctx context.Context, userID uuid.UUID, status AccountStatus, deletedAt *time.Time) error

	CreateEmailVerification(ctx context.Context, v *EmailVerification) error
	FindEmailVerificationByHash(ctx context.Context, tokenHash string) (*EmailVerification, error)
	MarkEmailVerified(ctx context.Context, verifID uuid.UUID, userID uuid.UUID, email string, now time.Time) error

	CreatePasswordReset(ctx context.Context, tok *PasswordResetToken) error
	FindPasswordResetByHash(ctx context.Context, tokenHash string) (*PasswordResetToken, error)
	ConsumePasswordReset(ctx context.Context, resetID uuid.UUID, userID uuid.UUID, newHash string, now time.Time) error

	UpsertPrimaryEmail(ctx context.Context, userID uuid.UUID, newEmail string, verified bool, now time.Time) error
	FindPrimaryEmail(ctx context.Context, userID uuid.UUID) (*UserEmail, error)
}

type IdentityRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *IdentityRepository) CreateAccount(
	ctx context.Context,
	user *User,
	cred *UserCredential,
	email *UserEmail,
	verif *EmailVerification,
) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(user).Error; err != nil {
			return err
		}
		if err := tx.Create(cred).Error; err != nil {
			return err
		}
		if err := tx.Create(email).Error; err != nil {
			return err
		}
		if verif != nil {
			if err := tx.Create(verif).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *IdentityRepository) FindUserByID(ctx context.Context, id uuid.UUID) (*User, error) {
	var user User
	if err := r.DB.WithContext(ctx).First(&user, "id = ?", id.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrUserNotFound
		}
		return nil, err
	}
	return &user, nil
}

func (r *IdentityRepository) FindUserByEmail(ctx context.Context, email string) (*User, *UserEmail, error) {
	var ue UserEmail
	if err := r.DB.WithContext(ctx).First(&ue, "email = ?", email).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrEmailNotFound
		}
		return nil, nil, err
	}
	user, err := r.FindUserByID(ctx, ue.UserID)
	if err != nil {
		return nil, nil, err
	}
	return user, &ue, nil
}

func (r *IdentityRepository) FindCredentialByUserID(ctx context.Context, userID uuid.UUID) (*UserCredential, error) {
	var cred UserCredential
	if err := r.DB.WithContext(ctx).First(&cred, "user_id = ?", userID.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrUserNotFound
		}
		return nil, err
	}
	return &cred, nil
}

func (r *IdentityRepository) UpdateCredential(ctx context.Context, cred *UserCredential) error {
	return r.DB.WithContext(ctx).
		Model(&UserCredential{}).
		Where("user_id = ?", cred.UserID.String()).
		Updates(map[string]any{
			"password_hash":   cred.PasswordHash,
			"failed_attempts": cred.FailedAttempts,
			"locked_until":    cred.LockedUntil,
			"password_set_at": cred.PasswordSetAt,
			"updated_at":      cred.UpdatedAt,
		}).Error
}

func (r *IdentityRepository) IncrementFailedAttempt(ctx context.Context, userID uuid.UUID, maxAttempts int, lockUntil, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&UserCredential{}).
			Where("user_id = ?", userID.String()).
			Updates(map[string]any{
				"failed_attempts": gorm.Expr("failed_attempts + 1"),
				"updated_at":      now,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&UserCredential{}).
			Where("user_id = ? AND failed_attempts >= ?", userID.String(), maxAttempts).
			Update("locked_until", lockUntil).Error
	})
}

func (r *IdentityRepository) ResetFailedAttempts(ctx context.Context, userID uuid.UUID, now time.Time) error {
	return r.DB.WithContext(ctx).
		Model(&UserCredential{}).
		Where("user_id = ?", userID.String()).
		Updates(map[string]any{
			"failed_attempts": 0,
			"locked_until":    nil,
			"updated_at":      now,
		}).Error
}

func (r *IdentityRepository) UpdateUserStatus(ctx context.Context, userID uuid.UUID, status AccountStatus, deletedAt *time.Time) error {
	return r.DB.WithContext(ctx).
		Model(&User{}).
		Where("id = ?", userID.String()).
		Updates(map[string]any{
			"status":     status,
			"deleted_at": deletedAt,
			"updated_at": time.Now().UTC(),
		}).Error
}

func (r *IdentityRepository) CreateEmailVerification(ctx context.Context, v *EmailVerification) error {
	return r.DB.WithContext(ctx).Create(v).Error
}

func (r *IdentityRepository) FindEmailVerificationByHash(ctx context.Context, tokenHash string) (*EmailVerification, error) {
	var v EmailVerification
	if err := r.DB.WithContext(ctx).First(&v, "token_hash = ?", tokenHash).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTokenNotFound
		}
		return nil, err
	}
	return &v, nil
}

func (r *IdentityRepository) MarkEmailVerified(ctx context.Context, verifID, userID uuid.UUID, email string, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&EmailVerification{}).
			Where("id = ?", verifID.String()).
			Update("used_at", now).Error; err != nil {
			return err
		}

		if err := tx.Model(&User{}).
			Where("id = ? AND status = ?", userID.String(), StatusPendingVerification).
			Updates(map[string]any{
				"status":     StatusActive,
				"updated_at": now,
			}).Error; err != nil {
			return err
		}

		// Ensure this email exists as the verified primary email for the user.
		var existing UserEmail
		err := tx.First(&existing, "email = ? AND user_id = ?", email, userID.String()).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			if err := tx.Model(&UserEmail{}).Where("user_id = ?", userID.String()).Update("is_primary", false).Error; err != nil {
				return err
			}
			return tx.Create(&UserEmail{
				ID:         shared.NewID(),
				UserID:     userID,
				Email:      email,
				IsPrimary:  true,
				Verified:   true,
				VerifiedAt: &now,
				CreatedAt:  now,
				UpdatedAt:  now,
			}).Error
		}
		if err != nil {
			return err
		}

		if err := tx.Model(&UserEmail{}).Where("user_id = ? AND id <> ?", userID.String(), existing.ID.String()).Update("is_primary", false).Error; err != nil {
			return err
		}
		return tx.Model(&UserEmail{}).Where("id = ?", existing.ID.String()).Updates(map[string]any{
			"is_primary":  true,
			"verified":    true,
			"verified_at": now,
			"updated_at":  now,
		}).Error
	})
}

func (r *IdentityRepository) CreatePasswordReset(ctx context.Context, tok *PasswordResetToken) error {
	return r.DB.WithContext(ctx).Create(tok).Error
}

func (r *IdentityRepository) FindPasswordResetByHash(ctx context.Context, tokenHash string) (*PasswordResetToken, error) {
	var tok PasswordResetToken
	if err := r.DB.WithContext(ctx).First(&tok, "token_hash = ?", tokenHash).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTokenNotFound
		}
		return nil, err
	}
	return &tok, nil
}

func (r *IdentityRepository) ConsumePasswordReset(ctx context.Context, resetID, userID uuid.UUID, newHash string, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&PasswordResetToken{}).Where("id = ?", resetID.String()).Update("used_at", now).Error; err != nil {
			return err
		}
		if err := tx.Model(&User{}).
			Where("id = ?", userID.String()).
			Updates(map[string]any{
				"credentials_version": gorm.Expr("credentials_version + 1"),
				"updated_at":          now,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&UserCredential{}).Where("user_id = ?", userID.String()).Updates(map[string]any{
			"password_hash":   newHash,
			"failed_attempts": 0,
			"locked_until":    nil,
			"password_set_at": now,
			"updated_at":      now,
		}).Error
	})
}

func (r *IdentityRepository) UpsertPrimaryEmail(ctx context.Context, userID uuid.UUID, newEmail string, verified bool, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&UserEmail{}).Where("user_id = ?", userID.String()).Update("is_primary", false).Error; err != nil {
			return err
		}
		var verifiedAt *time.Time
		if verified {
			verifiedAt = &now
		}
		return tx.Create(&UserEmail{
			ID:         shared.NewID(),
			UserID:     userID,
			Email:      newEmail,
			IsPrimary:  true,
			Verified:   verified,
			VerifiedAt: verifiedAt,
			CreatedAt:  now,
			UpdatedAt:  now,
		}).Error
	})
}

func (r *IdentityRepository) FindPrimaryEmail(ctx context.Context, userID uuid.UUID) (*UserEmail, error) {
	var ue UserEmail
	if err := r.DB.WithContext(ctx).First(&ue, "user_id = ? AND is_primary = ?", userID.String(), true).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrEmailNotFound
		}
		return nil, err
	}
	return &ue, nil
}
