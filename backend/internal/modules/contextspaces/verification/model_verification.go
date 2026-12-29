package verification

import (
	"time"

	"github.com/google/uuid"

	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

const (
	CapVerificationRead    secauthz.Capability = "verification.read"
	CapVerificationPropose secauthz.Capability = "verification.propose"
	CapVerificationDecide  secauthz.Capability = "verification.decide"
)

type ContextVerificationRecord struct {
	ID             uuid.UUID       `gorm:"type:uuid;primaryKey"`
	ContextSpaceID uuid.UUID       `gorm:"type:uuid;not null"`
	NodeID         uuid.UUID       `gorm:"type:uuid;not null"`
	NodeVersion    int64           `gorm:"not null"`
	ContentHash    string          `gorm:"type:text;not null"`
	FromState      string          `gorm:"type:text;not null"`
	ToState        string          `gorm:"type:text;not null"`
	Action         string          `gorm:"type:text;not null"`
	Reason         string          `gorm:"type:text;not null;default:''"`
	ActorID        uuid.UUID       `gorm:"type:uuid;not null"`
	ActorType      secid.ActorType `gorm:"type:text;not null"`
	CreatedAt      time.Time       `gorm:"not null"`
}

func (ContextVerificationRecord) TableName() string { return "context_verification_records" }

type ProposeRequest struct {
	Reason string `json:"reason" validate:"max=1000"`
}

type DecideRequest struct {
	ToState string `json:"to_state" validate:"required,oneof=needs_review verified deprecated"`
	Reason  string `json:"reason" validate:"max=1000"`
}

type DTO struct {
	ID             string          `json:"id"`
	ContextSpaceID string          `json:"context_space_id"`
	NodeID         string          `json:"node_id"`
	NodeVersion    int64           `json:"node_version"`
	ContentHash    string          `json:"content_hash"`
	FromState      string          `json:"from_state"`
	ToState        string          `json:"to_state"`
	Action         string          `json:"action"`
	Reason         string          `json:"reason"`
	ActorID        string          `json:"actor_id"`
	ActorType      secid.ActorType `json:"actor_type"`
	CreatedAt      time.Time       `json:"created_at"`
}

func toDTO(v *ContextVerificationRecord) DTO {
	return DTO{
		ID:             v.ID.String(),
		ContextSpaceID: v.ContextSpaceID.String(),
		NodeID:         v.NodeID.String(),
		NodeVersion:    v.NodeVersion,
		ContentHash:    v.ContentHash,
		FromState:      v.FromState,
		ToState:        v.ToState,
		Action:         v.Action,
		Reason:         v.Reason,
		ActorID:        v.ActorID.String(),
		ActorType:      v.ActorType,
		CreatedAt:      v.CreatedAt,
	}
}
