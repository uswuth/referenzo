package sessions

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var (
	ErrSessionNotFound      = errors.New("session not found")
	ErrRefreshTokenNotFound = errors.New("refresh token not found")
)

type SessionRepositoryInterface interface {
	CreateSession(ctx context.Context, sess *Session, refresh *RefreshToken, device *SessionDevice) error
	FindSessionByTokenHash(ctx context.Context, tokenHash string) (*Session, error)
	FindSessionByID(ctx context.Context, sessionID uuid.UUID) (*Session, error)
	ListActiveSessions(ctx context.Context, userID uuid.UUID, now time.Time) ([]SessionDTO, error)
	RevokeSession(ctx context.Context, sessionID, userID uuid.UUID, now time.Time) error
	RevokeAllUserSessions(ctx context.Context, userID uuid.UUID, now time.Time) error
	TouchSession(ctx context.Context, sessionID uuid.UUID, now time.Time) error

	FindRefreshTokenByHash(ctx context.Context, tokenHash string) (*RefreshToken, error)
	RotateRefreshToken(ctx context.Context, oldID uuid.UUID, next *RefreshToken, session *Session, newSessHash string, now time.Time) error
	RevokeFamily(ctx context.Context, familyID, sessionID uuid.UUID, now time.Time) error

	RecordAuthEvent(ctx context.Context, evt *AuthenticationEvent) error
}

type SessionRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *SessionRepository) CreateSession(ctx context.Context, sess *Session, refresh *RefreshToken, device *SessionDevice) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(sess).Error; err != nil {
			return err
		}
		if err := tx.Create(refresh).Error; err != nil {
			return err
		}
		if device != nil {
			if err := tx.Create(device).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *SessionRepository) FindSessionByTokenHash(ctx context.Context, tokenHash string) (*Session, error) {
	var sess Session
	if err := r.DB.WithContext(ctx).First(&sess, "token_hash = ?", tokenHash).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrSessionNotFound
		}
		return nil, err
	}
	return &sess, nil
}

func (r *SessionRepository) FindSessionByID(ctx context.Context, sessionID uuid.UUID) (*Session, error) {
	var sess Session
	if err := r.DB.WithContext(ctx).First(&sess, "id = ?", sessionID.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrSessionNotFound
		}
		return nil, err
	}
	return &sess, nil
}

func (r *SessionRepository) ListActiveSessions(ctx context.Context, userID uuid.UUID, now time.Time) ([]SessionDTO, error) {
	var rows []struct {
		ID          string
		DeviceLabel string
		IPAddress   string
		UserAgent   string
		LastSeenAt  time.Time
		ExpiresAt   time.Time
		CreatedAt   time.Time
	}

	err := r.DB.WithContext(ctx).
		Table("sessions").
		Select("sessions.id, COALESCE(session_devices.device_label, 'Unknown device') AS device_label, COALESCE(session_devices.ip_address, '') AS ip_address, COALESCE(session_devices.user_agent, '') AS user_agent, sessions.last_seen_at, sessions.expires_at, sessions.created_at").
		Joins("LEFT JOIN session_devices ON session_devices.session_id = sessions.id").
		Where("sessions.user_id = ? AND sessions.revoked_at IS NULL AND sessions.expires_at > ?", userID.String(), now).
		Order("sessions.last_seen_at DESC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	out := make([]SessionDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, SessionDTO{
			ID:          row.ID,
			DeviceLabel: row.DeviceLabel,
			IPAddress:   row.IPAddress,
			UserAgent:   row.UserAgent,
			LastSeenAt:  row.LastSeenAt,
			ExpiresAt:   row.ExpiresAt,
			CreatedAt:   row.CreatedAt,
		})
	}
	return out, nil
}

func (r *SessionRepository) RevokeSession(ctx context.Context, sessionID, userID uuid.UUID, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&Session{}).
			Where("id = ? AND user_id = ? AND revoked_at IS NULL", sessionID.String(), userID.String()).
			Update("revoked_at", now)
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrSessionNotFound
		}
		return tx.Model(&RefreshToken{}).
			Where("session_id = ? AND revoked_at IS NULL", sessionID.String()).
			Update("revoked_at", now).Error
	})
}

func (r *SessionRepository) RevokeAllUserSessions(ctx context.Context, userID uuid.UUID, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&Session{}).
			Where("user_id = ? AND revoked_at IS NULL", userID.String()).
			Update("revoked_at", now).Error; err != nil {
			return err
		}
		return tx.Model(&RefreshToken{}).
			Where("user_id = ? AND revoked_at IS NULL", userID.String()).
			Update("revoked_at", now).Error
	})
}

func (r *SessionRepository) TouchSession(ctx context.Context, sessionID uuid.UUID, now time.Time) error {
	return r.DB.WithContext(ctx).Model(&Session{}).Where("id = ?", sessionID.String()).Update("last_seen_at", now).Error
}

func (r *SessionRepository) FindRefreshTokenByHash(ctx context.Context, tokenHash string) (*RefreshToken, error) {
	var tok RefreshToken
	if err := r.DB.WithContext(ctx).First(&tok, "token_hash = ?", tokenHash).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrRefreshTokenNotFound
		}
		return nil, err
	}
	return &tok, nil
}

func (r *SessionRepository) RotateRefreshToken(ctx context.Context, oldID uuid.UUID, next *RefreshToken, session *Session, newSessHash string, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&RefreshToken{}).Where("id = ?", oldID.String()).Update("used_at", now).Error; err != nil {
			return err
		}
		if err := tx.Create(next).Error; err != nil {
			return err
		}
		return tx.Model(&Session{}).Where("id = ?", session.ID.String()).Updates(map[string]any{
			"token_hash":   newSessHash,
			"expires_at":   session.ExpiresAt,
			"last_seen_at": now,
		}).Error
	})
}

func (r *SessionRepository) RevokeFamily(ctx context.Context, familyID, sessionID uuid.UUID, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&RefreshToken{}).Where("family_id = ? AND revoked_at IS NULL", familyID.String()).Update("revoked_at", now).Error; err != nil {
			return err
		}
		return tx.Model(&Session{}).Where("id = ? AND revoked_at IS NULL", sessionID.String()).Update("revoked_at", now).Error
	})
}

func (r *SessionRepository) RecordAuthEvent(ctx context.Context, evt *AuthenticationEvent) error {
	return r.DB.WithContext(ctx).Create(evt).Error
}
