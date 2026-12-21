package identity

import (
	"time"

	"github.com/google/uuid"
)

type AccountStatus string

const (
	StatusPendingVerification AccountStatus = "pending_verification"
	StatusActive              AccountStatus = "active"
	StatusSuspended           AccountStatus = "suspended"
	StatusDeleted             AccountStatus = "deleted"
)

type User struct {
	ID                 uuid.UUID     `gorm:"type:text;primaryKey"`
	Status             AccountStatus `gorm:"type:text;not null;default:'pending_verification';index"`
	CredentialsVersion int64         `gorm:"not null;default:1"`
	CreatedAt          time.Time     `gorm:"not null"`
	UpdatedAt          time.Time     `gorm:"not null"`
	DeletedAt          *time.Time    `gorm:"index"`
}

func (User) TableName() string { return "users" }

type UserCredential struct {
	UserID         uuid.UUID  `gorm:"type:text;primaryKey"`
	PasswordHash   string     `gorm:"type:text;not null"`
	FailedAttempts int        `gorm:"not null;default:0"`
	LockedUntil    *time.Time `gorm:"index"`
	PasswordSetAt  time.Time  `gorm:"not null"`
	UpdatedAt      time.Time  `gorm:"not null"`
}

func (UserCredential) TableName() string { return "user_credentials" }

type UserEmail struct {
	ID         uuid.UUID  `gorm:"type:text;primaryKey"`
	UserID     uuid.UUID  `gorm:"type:text;not null;index"`
	Email      string     `gorm:"type:text;not null;uniqueIndex"`
	IsPrimary  bool       `gorm:"not null;default:false"`
	Verified   bool       `gorm:"not null;default:false"`
	VerifiedAt *time.Time `gorm:""`
	CreatedAt  time.Time  `gorm:"not null"`
	UpdatedAt  time.Time  `gorm:"not null"`
}

func (UserEmail) TableName() string { return "user_emails" }

// ExternalIdentity maps future Clerk / GitHub OAuth accounts to Referenzo's internal User.ID.
type ExternalIdentity struct {
	ID             uuid.UUID `gorm:"type:text;primaryKey"`
	UserID         uuid.UUID `gorm:"type:text;not null;index"`
	Provider       string    `gorm:"type:text;not null;uniqueIndex:idx_ext_provider_sub"`
	ProviderUserID string    `gorm:"type:text;not null;uniqueIndex:idx_ext_provider_sub"`
	Email          string    `gorm:"type:text;not null;default:''"`
	MetadataJSON   string    `gorm:"type:text;not null;default:'{}'"`
	CreatedAt      time.Time `gorm:"not null"`
	UpdatedAt      time.Time `gorm:"not null"`
}

func (ExternalIdentity) TableName() string { return "external_identities" }

type EmailVerification struct {
	ID        uuid.UUID  `gorm:"type:text;primaryKey"`
	UserID    uuid.UUID  `gorm:"type:text;not null;index"`
	Email     string     `gorm:"type:text;not null"`
	TokenHash string     `gorm:"type:text;not null;uniqueIndex"`
	ExpiresAt time.Time  `gorm:"not null;index"`
	UsedAt    *time.Time `gorm:""`
	CreatedAt time.Time  `gorm:"not null"`
}

func (EmailVerification) TableName() string { return "email_verifications" }

type PasswordResetToken struct {
	ID        uuid.UUID  `gorm:"type:text;primaryKey"`
	UserID    uuid.UUID  `gorm:"type:text;not null;index"`
	TokenHash string     `gorm:"type:text;not null;uniqueIndex"`
	ExpiresAt time.Time  `gorm:"not null;index"`
	UsedAt    *time.Time `gorm:""`
	CreatedAt time.Time  `gorm:"not null"`
}

func (PasswordResetToken) TableName() string { return "password_reset_tokens" }
