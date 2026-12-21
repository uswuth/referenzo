package sessions

import (
	"time"

	"github.com/google/uuid"
)

type Session struct {
	ID                 uuid.UUID  `gorm:"type:text;primaryKey"`
	UserID             uuid.UUID  `gorm:"type:text;not null;index"`
	TokenHash          string     `gorm:"type:text;not null;uniqueIndex"`
	CSRFToken          string     `gorm:"type:text;not null"`
	CredentialsVersion int64      `gorm:"not null;default:1"`
	ExpiresAt          time.Time  `gorm:"not null;index"`
	RevokedAt          *time.Time `gorm:"index"`
	LastSeenAt         time.Time  `gorm:"not null"`
	CreatedAt          time.Time  `gorm:"not null"`
}

func (Session) TableName() string { return "sessions" }

type RefreshToken struct {
	ID        uuid.UUID  `gorm:"type:text;primaryKey"`
	SessionID uuid.UUID  `gorm:"type:text;not null;index"`
	UserID    uuid.UUID  `gorm:"type:text;not null;index"`
	FamilyID  uuid.UUID  `gorm:"type:text;not null;index"`
	TokenHash string     `gorm:"type:text;not null;uniqueIndex"`
	ExpiresAt time.Time  `gorm:"not null;index"`
	UsedAt    *time.Time `gorm:""`
	RevokedAt *time.Time `gorm:""`
	CreatedAt time.Time  `gorm:"not null"`
}

func (RefreshToken) TableName() string { return "refresh_tokens" }

type SessionDevice struct {
	ID          uuid.UUID `gorm:"type:text;primaryKey"`
	SessionID   uuid.UUID `gorm:"type:text;not null;uniqueIndex"`
	UserID      uuid.UUID `gorm:"type:text;not null;index"`
	UserAgent   string    `gorm:"type:text;not null;default:''"`
	IPAddress   string    `gorm:"type:text;not null;default:''"`
	DeviceLabel string    `gorm:"type:text;not null;default:'Unknown device'"`
	CreatedAt   time.Time `gorm:"not null"`
}

func (SessionDevice) TableName() string { return "session_devices" }

type AuthenticationEvent struct {
	ID        uuid.UUID `gorm:"type:text;primaryKey"`
	UserID    string    `gorm:"type:text;not null;index"`
	SessionID string    `gorm:"type:text;not null;default:''"`
	EventType string    `gorm:"type:text;not null;index"`
	Outcome   string    `gorm:"type:text;not null"`
	IPAddress string    `gorm:"type:text;not null;default:''"`
	UserAgent string    `gorm:"type:text;not null;default:''"`
	Detail    string    `gorm:"type:text;not null;default:''"`
	CreatedAt time.Time `gorm:"not null;index"`
}

func (AuthenticationEvent) TableName() string { return "authentication_events" }

type SessionDTO struct {
	ID          string    `json:"id"`
	DeviceLabel string    `json:"device_label"`
	IPAddress   string    `json:"ip_address"`
	UserAgent   string    `json:"user_agent"`
	Current     bool      `json:"current"`
	LastSeenAt  time.Time `json:"last_seen_at"`
	ExpiresAt   time.Time `json:"expires_at"`
	CreatedAt   time.Time `json:"created_at"`
}

type IssuedSession struct {
	Session      *Session
	RawSession   string
	RawRefresh   string
	AccessToken  string
	AccessExpiry time.Time
}
