package sessions

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var (
	ErrSessionNotFound         = errors.New("session not found")
	ErrRefreshTokenNotFound    = errors.New("refresh token not found")
	ErrRefreshTokenAlreadyUsed = errors.New("refresh token already used")
	ErrRefreshTokenRevoked     = errors.New("refresh token revoked")
	ErrRefreshTokenExpired     = errors.New("refresh token expired")
)

type SessionRepositoryInterface interface {
	CreateSession(ctx context.Context, sess *Session, refresh *RefreshToken, device *SessionDevice) error
	CreateSessionTx(tx *gorm.DB, sess *Session, refresh *RefreshToken, device *SessionDevice) error
	FindSessionByTokenHash(ctx context.Context, tokenHash string) (*Session, error)
	FindSessionByID(ctx context.Context, sessionID uuid.UUID) (*Session, error)
	ListActiveSessions(ctx context.Context, userID uuid.UUID, now time.Time, enforceAbsoluteExpiry bool) ([]SessionDTO, error)
	RevokeSession(ctx context.Context, sessionID, userID uuid.UUID, now time.Time) error
	RevokeAllUserSessions(ctx context.Context, userID uuid.UUID, now time.Time) error
	TouchSession(ctx context.Context, sessionID uuid.UUID, now time.Time) error
	BackfillAbsoluteExpiresAt(ctx context.Context, ttl time.Duration, batchSize int) (int64, error)

	FindRefreshTokenByHash(ctx context.Context, tokenHash string) (*RefreshToken, error)
	RotateRefreshToken(ctx context.Context, oldID uuid.UUID, next *RefreshToken, session *Session, newSessHash string, now time.Time, enforceAbsoluteExpiry bool) error
	RevokeFamily(ctx context.Context, familyID, sessionID uuid.UUID, now time.Time) error

	RecordAuthEvent(ctx context.Context, evt *AuthenticationEvent) error
}

type SessionRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *SessionRepository) CreateSession(ctx context.Context, sess *Session, refresh *RefreshToken, device *SessionDevice) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return r.CreateSessionTx(tx, sess, refresh, device)
	})
}

func (r *SessionRepository) CreateSessionTx(tx *gorm.DB, sess *Session, refresh *RefreshToken, device *SessionDevice) error {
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

func (r *SessionRepository) ListActiveSessions(ctx context.Context, userID uuid.UUID, now time.Time, enforceAbsoluteExpiry bool) ([]SessionDTO, error) {
	var rows []struct {
		ID          string
		ClientType  string
		DeviceLabel string
		IPAddress   string
		UserAgent   string
		LastSeenAt  time.Time
		ExpiresAt   time.Time
		CreatedAt   time.Time
	}

	whereClause := "sessions.user_id = ? AND sessions.revoked_at IS NULL AND sessions.expires_at > ? AND (sessions.absolute_expires_at IS NULL OR sessions.absolute_expires_at > ?)"
	if enforceAbsoluteExpiry {
		whereClause = "sessions.user_id = ? AND sessions.revoked_at IS NULL AND sessions.expires_at > ? AND sessions.absolute_expires_at IS NOT NULL AND sessions.absolute_expires_at > ?"
	}

	err := r.DB.WithContext(ctx).
		Table("sessions").
		Select("sessions.id, sessions.client_type, COALESCE(session_devices.device_label, 'Unknown device') AS device_label, COALESCE(session_devices.ip_address, '') AS ip_address, COALESCE(session_devices.user_agent, '') AS user_agent, sessions.last_seen_at, sessions.expires_at, sessions.created_at").
		Joins("LEFT JOIN session_devices ON session_devices.session_id = sessions.id").
		Where(whereClause, userID.String(), now, now).
		Order("sessions.last_seen_at DESC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	out := make([]SessionDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, SessionDTO{
			ID:          row.ID,
			ClientType:  row.ClientType,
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

// BackfillAbsoluteExpiresAt populates absolute_expires_at in idempotent batches
// using Go UTC time arithmetic so both SQLite and PostgreSQL remain consistent.
func (r *SessionRepository) BackfillAbsoluteExpiresAt(ctx context.Context, ttl time.Duration, batchSize int) (int64, error) {
	if ttl <= 0 {
		return 0, errors.New("absolute session TTL must be positive")
	}
	if batchSize <= 0 {
		batchSize = 500
	}

	var total int64
	for {
		var rows []struct {
			ID        string
			CreatedAt time.Time
		}
		if err := r.DB.WithContext(ctx).
			Model(&Session{}).
			Select("id", "created_at").
			Where("absolute_expires_at IS NULL").
			Order("created_at ASC, id ASC").
			Limit(batchSize).
			Find(&rows).Error; err != nil {
			return total, err
		}
		if len(rows) == 0 {
			return total, nil
		}

		err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
			for _, row := range rows {
				absExp := row.CreatedAt.UTC().Add(ttl)
				res := tx.Model(&Session{}).
					Where("id = ? AND absolute_expires_at IS NULL", row.ID).
					Update("absolute_expires_at", absExp)
				if res.Error != nil {
					return res.Error
				}
				total += res.RowsAffected
			}
			return nil
		})
		if err != nil {
			return total, err
		}
	}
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

func (r *SessionRepository) RotateRefreshToken(ctx context.Context, oldID uuid.UUID, next *RefreshToken, session *Session, newSessHash string, now time.Time, enforceAbsoluteExpiry bool) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// Conditional consume guarantees at most one concurrent caller can mark this
		// refresh token as used and mint a descendant on both SQLite and PostgreSQL.
		consumeRes := tx.Model(&RefreshToken{}).
			Where("id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?", oldID.String(), now).
			Update("used_at", now)
		if consumeRes.Error != nil {
			return consumeRes.Error
		}
		if consumeRes.RowsAffected != 1 {
			return classifyRefreshTokenConsumeFailure(tx, oldID, now)
		}

		// Ensure the owning session is still active and within absolute lifetime before issuing a replacement token.
		sessWhere := "id = ? AND revoked_at IS NULL AND expires_at > ? AND (absolute_expires_at IS NULL OR absolute_expires_at > ?)"
		if enforceAbsoluteExpiry {
			sessWhere = "id = ? AND revoked_at IS NULL AND expires_at > ? AND absolute_expires_at IS NOT NULL AND absolute_expires_at > ?"
		}
		sessRes := tx.Model(&Session{}).
			Where(sessWhere, session.ID.String(), now, now).
			Updates(map[string]any{
				"token_hash":   newSessHash,
				"expires_at":   session.ExpiresAt,
				"last_seen_at": now,
			})
		if sessRes.Error != nil {
			return sessRes.Error
		}
		if sessRes.RowsAffected != 1 {
			return ErrSessionNotFound
		}

		return tx.Create(next).Error
	})
}

func classifyRefreshTokenConsumeFailure(tx *gorm.DB, tokenID uuid.UUID, now time.Time) error {
	var current struct {
		UsedAt    *time.Time
		RevokedAt *time.Time
		ExpiresAt time.Time
	}
	err := tx.Model(&RefreshToken{}).
		Select("used_at", "revoked_at", "expires_at").
		Where("id = ?", tokenID.String()).
		Take(&current).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrRefreshTokenNotFound
		}
		return err
	}

	switch {
	case current.UsedAt != nil:
		return ErrRefreshTokenAlreadyUsed
	case current.RevokedAt != nil:
		return ErrRefreshTokenRevoked
	case !current.ExpiresAt.After(now):
		return ErrRefreshTokenExpired
	default:
		return errors.New("refresh token conditional update affected 0 rows for active token")
	}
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
