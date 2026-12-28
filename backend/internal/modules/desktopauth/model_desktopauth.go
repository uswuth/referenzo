package desktopauth

import (
	"time"

	"github.com/google/uuid"
)

const (
	StatusPending  = "pending"
	StatusApproved = "approved"
	StatusDenied   = "denied"
	StatusConsumed = "consumed"
	StatusExpired  = "expired"

	PKCEMethodS256 = "S256"

	PendingTransactionTTL = 5 * time.Minute
	AuthCodeTTL           = 60 * time.Second
	CallbackPath          = "/oauth/callback"
)

// DesktopAuthTransaction tracks a short-lived, single-use OAuth 2.0 + PKCE
// authorization transaction for the Wails desktop client.
//
// Security notes:
//   - Raw OAuth state is stored briefly while pending so it can be echoed once
//     in the loopback callback URL, and is cleared to NULL atomically on every
//     terminal transition (approved, denied, expired).
//   - CodeHash stores the SHA-256 hex digest of the 256-bit authorization code
//     and is retained after consumption for replay detection.
//   - There is intentionally no failed_attempts burn counter; wrong-code probes
//     must never invalidate a legitimate user's authorization transaction.
type DesktopAuthTransaction struct {
	ID                  uuid.UUID  `gorm:"type:varchar(36);primaryKey"`
	ClientID            string     `gorm:"type:varchar(64);not null;index"`
	RedirectURI         string     `gorm:"type:varchar(255);not null"`
	CodeChallenge       string     `gorm:"type:varchar(128);not null"`
	CodeChallengeMethod string     `gorm:"type:varchar(16);not null"`
	State               *string    `gorm:"type:varchar(256)"`
	Status              string     `gorm:"type:varchar(16);not null;index:idx_desktop_auth_tx_status_exp"`
	ApprovedByUserID    *uuid.UUID `gorm:"type:varchar(36);index"`
	CodeHash            *string    `gorm:"type:varchar(64);uniqueIndex"`
	ApprovedAt          *time.Time
	ConsumedAt          *time.Time
	ExpiresAt           time.Time `gorm:"not null;index:idx_desktop_auth_tx_status_exp"`
	CreatedAt           time.Time `gorm:"not null"`
}

func (DesktopAuthTransaction) TableName() string {
	return "desktop_auth_transactions"
}

type AuthorizeRequest struct {
	ClientID            string `json:"client_id" validate:"required"`
	RedirectURI         string `json:"redirect_uri" validate:"required"`
	CodeChallenge       string `json:"code_challenge" validate:"required"`
	CodeChallengeMethod string `json:"code_challenge_method" validate:"required"`
	State               string `json:"state" validate:"required"`
}

type AuthorizeResponse struct {
	TransactionID string    `json:"transaction_id"`
	ExpiresAt     time.Time `json:"expires_at"`
}

// TransactionMetadataDTO exposes only non-sensitive metadata to the hosted
// consent UI. It never exposes state, code_hash, or code_challenge.
type TransactionMetadataDTO struct {
	TransactionID string    `json:"transaction_id"`
	ClientID      string    `json:"client_id"`
	Status        string    `json:"status"`
	ExpiresAt     time.Time `json:"expires_at"`
}

type CallbackResponse struct {
	RedirectURL string `json:"redirect_url"`
}

type ExchangeRequest struct {
	Code         string `json:"code" validate:"required"`
	CodeVerifier string `json:"code_verifier" validate:"required"`
	ClientID     string `json:"client_id" validate:"required"`
	RedirectURI  string `json:"redirect_uri" validate:"required"`
}

type DesktopTokenResponse struct {
	AccessToken      string    `json:"access_token"`
	AccessExpiresAt  time.Time `json:"access_expires_at"`
	RefreshToken     string    `json:"refresh_token"`
	RefreshExpiresAt time.Time `json:"refresh_expires_at"`
	SessionID        string    `json:"session_id"`
	UserID           string    `json:"user_id"`
	ClientType       string    `json:"client_type"`
}

type DesktopRefreshRequest struct {
	RefreshToken string `json:"refresh_token" validate:"required"`
}
