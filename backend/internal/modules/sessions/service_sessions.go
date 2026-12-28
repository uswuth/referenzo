package sessions

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

type SessionServiceInterface interface {
	PrepareSession(ctx context.Context, userID uuid.UUID, clientType, clientID, ip, userAgent string) (*PreparedSession, error)
	Issue(ctx context.Context, userID uuid.UUID, ip, userAgent string) (*IssuedSession, error)
	Rotate(ctx context.Context, rawRefreshToken, ip, userAgent string) (*IssuedSession, error)
	RotateForClient(ctx context.Context, rawRefreshToken, expectedClientType, ip, userAgent string) (*IssuedSession, error)
	ValidateSessionByToken(ctx context.Context, rawToken string) (uuid.UUID, uuid.UUID, string, error)
	ValidateSessionByID(ctx context.Context, sessionID uuid.UUID) (uuid.UUID, error)
	ListActive(ctx context.Context, userID, currentSessionID uuid.UUID) ([]SessionDTO, error)
	Revoke(ctx context.Context, sessionID, userID uuid.UUID) error
	RevokeAll(ctx context.Context, userID uuid.UUID) error
	Audit(ctx context.Context, userID, sessionID, eventType, outcome, ip, userAgent, detail string)
}

type SessionService struct {
	Repository SessionRepositoryInterface           `di.inject:"sessions.repository"`
	Identity   identity.IdentityRepositoryInterface `di.inject:"identity.repository"`
	Config     *config.Config                       `di.inject:"platform.config"`
	JWT        *shared.JWTManager                   `di.inject:"shared.jwt_manager"`
	Logger     *slog.Logger                         `di.inject:"platform.logger"`
}

func (s *SessionService) PrepareSession(ctx context.Context, userID uuid.UUID, clientType, clientID, ip, userAgent string) (*PreparedSession, error) {
	user, err := s.Identity.FindUserByID(ctx, userID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	if user.Status != identity.StatusActive {
		return nil, shared.NewForbiddenError("Account is not active")
	}

	rawSess, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	rawRefresh, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	csrf, err := shared.GenerateOpaqueToken(24)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	now := time.Now().UTC()
	sessionID := shared.NewID()
	familyID := uuid.New()

	absTTL := s.Config.AbsoluteSessionTTL
	if absTTL <= 0 {
		absTTL = 90 * 24 * time.Hour
	}
	absExpiresAt := now.Add(absTTL)
	expiresAt := now.Add(s.Config.SessionTTL)
	if expiresAt.After(absExpiresAt) {
		expiresAt = absExpiresAt
	}

	// Pre-sign the access JWT before persisting so signing failures leave zero DB rows.
	jwtStr, exp, err := s.JWT.SignAccessToken(userID.String(), sessionID.String())
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	sess := &Session{
		ID:                 sessionID,
		UserID:             userID,
		TokenHash:          shared.HashToken(rawSess),
		CSRFToken:          csrf,
		ClientType:         clientType,
		ClientID:           clientID,
		CredentialsVersion: user.CredentialsVersion,
		ExpiresAt:          expiresAt,
		AbsoluteExpiresAt:  &absExpiresAt,
		LastSeenAt:         now,
		CreatedAt:          now,
	}
	refresh := &RefreshToken{
		ID:        shared.NewID(),
		SessionID: sessionID,
		UserID:    userID,
		FamilyID:  familyID,
		TokenHash: shared.HashToken(rawRefresh),
		ExpiresAt: now.Add(s.Config.RefreshTokenTTL),
		CreatedAt: now,
	}
	device := &SessionDevice{
		ID:          shared.NewID(),
		SessionID:   sessionID,
		UserID:      userID,
		UserAgent:   truncate(userAgent, 255),
		IPAddress:   truncate(ip, 64),
		DeviceLabel: deriveDeviceLabel(userAgent),
		CreatedAt:   now,
	}

	return &PreparedSession{
		Session: sess,
		Refresh: refresh,
		Device:  device,
		Issued: &IssuedSession{
			Session:       sess,
			RawSession:    rawSess,
			RawRefresh:    rawRefresh,
			AccessToken:   jwtStr,
			AccessExpiry:  exp,
			RefreshExpiry: refresh.ExpiresAt,
		},
	}, nil
}

func (s *SessionService) Issue(ctx context.Context, userID uuid.UUID, ip, userAgent string) (*IssuedSession, error) {
	prepared, err := s.PrepareSession(ctx, userID, ClientTypeWeb, ClientIDWeb, ip, userAgent)
	if err != nil {
		return nil, err
	}
	if err := s.Repository.CreateSession(ctx, prepared.Session, prepared.Refresh, prepared.Device); err != nil {
		return nil, shared.NewInternalError(err)
	}
	return prepared.Issued, nil
}

func (s *SessionService) Rotate(ctx context.Context, rawRefreshToken, ip, userAgent string) (*IssuedSession, error) {
	return s.RotateForClient(ctx, rawRefreshToken, ClientTypeWeb, ip, userAgent)
}

func (s *SessionService) RotateForClient(ctx context.Context, rawRefreshToken, expectedClientType, ip, userAgent string) (*IssuedSession, error) {
	tok, err := s.Repository.FindRefreshTokenByHash(ctx, shared.HashToken(rawRefreshToken))
	if err != nil {
		if errors.Is(err, ErrRefreshTokenNotFound) {
			return nil, shared.NewUnauthorizedError("Invalid refresh token")
		}
		return nil, shared.NewInternalError(err)
	}

	now := time.Now().UTC()
	if tok.UsedAt != nil {
		return nil, s.revokeFamilyOnReuse(ctx, tok, ip, userAgent, now)
	}
	if tok.RevokedAt != nil {
		return nil, shared.NewUnauthorizedError("Refresh token revoked")
	}
	if !tok.ExpiresAt.After(now) {
		return nil, shared.NewUnauthorizedError("Refresh token expired")
	}

	sess, err := s.Repository.FindSessionByID(ctx, tok.SessionID)
	if err != nil || sess.RevokedAt != nil || !sess.ExpiresAt.After(now) {
		return nil, shared.NewUnauthorizedError("Session is no longer active")
	}
	if err := s.checkAbsoluteExpiry(sess, now); err != nil {
		return nil, err
	}
	// Enforce strict web/desktop refresh-token isolation before consuming the token
	// or modifying any session/refresh-token state.
	if expectedClientType != "" && sess.ClientType != expectedClientType {
		return nil, shared.NewUnauthorizedError("Refresh token is not valid for this client")
	}

	user, err := s.Identity.FindUserByID(ctx, tok.UserID)
	if err != nil || user.Status != identity.StatusActive {
		return nil, shared.NewForbiddenError("Account is not active")
	}
	if user.CredentialsVersion != sess.CredentialsVersion {
		return nil, shared.NewUnauthorizedError("Session invalidated due to credential change")
	}

	newRawSess, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	newRawRefresh, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	nextExpires := now.Add(s.Config.SessionTTL)
	if sess.AbsoluteExpiresAt != nil && nextExpires.After(*sess.AbsoluteExpiresAt) {
		nextExpires = *sess.AbsoluteExpiresAt
	}
	sess.ExpiresAt = nextExpires
	nextRefresh := &RefreshToken{
		ID:        shared.NewID(),
		SessionID: sess.ID,
		UserID:    sess.UserID,
		FamilyID:  tok.FamilyID,
		TokenHash: shared.HashToken(newRawRefresh),
		ExpiresAt: now.Add(s.Config.RefreshTokenTTL),
		CreatedAt: now,
	}

	if err := s.Repository.RotateRefreshToken(ctx, tok.ID, nextRefresh, sess, shared.HashToken(newRawSess), now, s.enforceAbsoluteExpiry()); err != nil {
		switch {
		case errors.Is(err, ErrRefreshTokenAlreadyUsed):
			return nil, s.revokeFamilyOnReuse(ctx, tok, ip, userAgent, now)
		case errors.Is(err, ErrRefreshTokenRevoked):
			return nil, shared.NewUnauthorizedError("Refresh token revoked")
		case errors.Is(err, ErrRefreshTokenExpired):
			return nil, shared.NewUnauthorizedError("Refresh token expired")
		case errors.Is(err, ErrRefreshTokenNotFound):
			return nil, shared.NewUnauthorizedError("Invalid refresh token")
		case errors.Is(err, ErrSessionNotFound):
			return nil, shared.NewUnauthorizedError("Session is no longer active")
		default:
			return nil, shared.NewInternalError(err)
		}
	}

	jwtStr, exp, err := s.JWT.SignAccessToken(sess.UserID.String(), sess.ID.String())
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	s.Audit(ctx, sess.UserID.String(), sess.ID.String(), "token_refresh", "success", ip, userAgent, "")

	return &IssuedSession{
		Session:       sess,
		RawSession:    newRawSess,
		RawRefresh:    newRawRefresh,
		AccessToken:   jwtStr,
		AccessExpiry:  exp,
		RefreshExpiry: nextRefresh.ExpiresAt,
	}, nil
}

func (s *SessionService) revokeFamilyOnReuse(ctx context.Context, tok *RefreshToken, ip, userAgent string, now time.Time) error {
	if err := s.Repository.RevokeFamily(ctx, tok.FamilyID, tok.SessionID, now); err != nil {
		if s.Logger != nil {
			s.Logger.Error("failed to revoke refresh token family after reuse detection",
				"family_id", tok.FamilyID.String(),
				"session_id", tok.SessionID.String(),
				"user_id", tok.UserID.String(),
				"error", err,
			)
		}
		s.Audit(ctx, tok.UserID.String(), tok.SessionID.String(), "token_reuse_revocation_failed", "failure", ip, userAgent, "Failed to revoke refresh token family after reuse detection")
		return shared.NewInternalError(err)
	}
	s.Audit(ctx, tok.UserID.String(), tok.SessionID.String(), "token_reuse_detected", "failure", ip, userAgent, "Refresh token reuse detected; session family revoked")
	return shared.NewUnauthorizedError("Refresh token reuse detected; session revoked")
}

func (s *SessionService) ValidateSessionByToken(ctx context.Context, rawToken string) (uuid.UUID, uuid.UUID, string, error) {
	sess, err := s.Repository.FindSessionByTokenHash(ctx, shared.HashToken(rawToken))
	if err != nil {
		return uuid.Nil, uuid.Nil, "", shared.NewUnauthorizedError("Invalid session")
	}
	return s.verifyActiveSession(ctx, sess)
}

func (s *SessionService) ValidateSessionByID(ctx context.Context, sessionID uuid.UUID) (uuid.UUID, error) {
	sess, err := s.Repository.FindSessionByID(ctx, sessionID)
	if err != nil {
		return uuid.Nil, shared.NewUnauthorizedError("Invalid session")
	}
	uid, _, _, err := s.verifyActiveSession(ctx, sess)
	return uid, err
}

func (s *SessionService) verifyActiveSession(ctx context.Context, sess *Session) (uuid.UUID, uuid.UUID, string, error) {
	now := time.Now().UTC()
	if sess.RevokedAt != nil || !sess.ExpiresAt.After(now) {
		return uuid.Nil, uuid.Nil, "", shared.NewUnauthorizedError("Session expired or revoked")
	}
	if err := s.checkAbsoluteExpiry(sess, now); err != nil {
		return uuid.Nil, uuid.Nil, "", err
	}

	user, err := s.Identity.FindUserByID(ctx, sess.UserID)
	if err != nil || user.Status != identity.StatusActive {
		return uuid.Nil, uuid.Nil, "", shared.NewForbiddenError("Account is not active")
	}
	if user.CredentialsVersion != sess.CredentialsVersion {
		return uuid.Nil, uuid.Nil, "", shared.NewUnauthorizedError("Session invalidated due to credential change")
	}

	if now.Sub(sess.LastSeenAt) >= time.Minute {
		if touchErr := s.Repository.TouchSession(ctx, sess.ID, now); touchErr != nil && s.Logger != nil {
			s.Logger.Warn("failed to update session last_seen_at", "session_id", sess.ID.String(), "error", touchErr)
		}
	}
	return sess.UserID, sess.ID, sess.CSRFToken, nil
}

func (s *SessionService) ListActive(ctx context.Context, userID, currentSessionID uuid.UUID) ([]SessionDTO, error) {
	list, err := s.Repository.ListActiveSessions(ctx, userID, time.Now().UTC(), s.enforceAbsoluteExpiry())
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	cur := currentSessionID.String()
	for i := range list {
		list[i].Current = list[i].ID == cur
	}
	return list, nil
}

func (s *SessionService) enforceAbsoluteExpiry() bool {
	return s.Config != nil && s.Config.AbsoluteSessionTTLEnforce
}

func (s *SessionService) checkAbsoluteExpiry(sess *Session, now time.Time) error {
	if sess.AbsoluteExpiresAt == nil {
		if s.enforceAbsoluteExpiry() {
			return shared.NewUnauthorizedError("Session reached maximum lifetime")
		}
		return nil
	}
	if !sess.AbsoluteExpiresAt.After(now) {
		return shared.NewUnauthorizedError("Session reached maximum lifetime")
	}
	return nil
}

func (s *SessionService) Revoke(ctx context.Context, sessionID, userID uuid.UUID) error {
	if err := s.Repository.RevokeSession(ctx, sessionID, userID, time.Now().UTC()); err != nil {
		if errors.Is(err, ErrSessionNotFound) {
			return shared.NewNotFoundError("Session not found")
		}
		return shared.NewInternalError(err)
	}
	return nil
}

func (s *SessionService) RevokeAll(ctx context.Context, userID uuid.UUID) error {
	if err := s.Repository.RevokeAllUserSessions(ctx, userID, time.Now().UTC()); err != nil {
		return shared.NewInternalError(err)
	}
	return nil
}

func (s *SessionService) Audit(ctx context.Context, userID, sessionID, eventType, outcome, ip, userAgent, detail string) {
	if err := s.Repository.RecordAuthEvent(ctx, &AuthenticationEvent{
		ID:        shared.NewID(),
		UserID:    userID,
		SessionID: sessionID,
		EventType: eventType,
		Outcome:   outcome,
		IPAddress: truncate(ip, 64),
		UserAgent: truncate(userAgent, 255),
		Detail:    truncate(detail, 255),
		CreatedAt: time.Now().UTC(),
	}); err != nil && s.Logger != nil {
		s.Logger.Error("failed to record auth audit event", "event_type", eventType, "user_id", userID, "error", err)
	}
}

func deriveDeviceLabel(ua string) string {
	lower := strings.ToLower(ua)
	switch {
	case strings.Contains(lower, "windows"):
		return "Windows Client"
	case strings.Contains(lower, "macintosh"), strings.Contains(lower, "mac os"):
		return "macOS Client"
	case strings.Contains(lower, "linux"):
		return "Linux Client"
	case strings.Contains(lower, "curl"), strings.Contains(lower, "http"):
		return "API Client"
	default:
		return "Desktop / Browser"
	}
}

func truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen]
}
