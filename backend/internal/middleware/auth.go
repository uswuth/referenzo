package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/shared"
)

const (
	SessionCookieName = "rfz_session"
	RefreshCookieName = "rfz_refresh"
	CSRFCookieName    = "rfz_csrf"
	CSRFHeaderName    = "X-CSRF-Token"

	LocalUserIDKey    = "auth_user_id"
	LocalSessionIDKey = "auth_session_id"
)

type SessionValidator interface {
	ValidateSessionByToken(ctx context.Context, rawToken string) (userID uuid.UUID, sessionID uuid.UUID, csrfToken string, err error)
	ValidateSessionByID(ctx context.Context, sessionID uuid.UUID) (userID uuid.UUID, err error)
}

func RequireAuth(jwtMgr *shared.JWTManager, sessions SessionValidator) fiber.Handler {
	return func(c fiber.Ctx) error {
		authHeader := strings.TrimSpace(c.Get("Authorization"))
		if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
			rawJWT := strings.TrimSpace(authHeader[7:])
			claims, err := jwtMgr.VerifyAccessToken(rawJWT)
			if err != nil {
				return err
			}
			sid, parseErr := uuid.Parse(claims.SessionID)
			if parseErr != nil {
				return shared.NewUnauthorizedError("Invalid session identifier")
			}
			uid, sessErr := sessions.ValidateSessionByID(c.Context(), sid)
			if sessErr != nil {
				return sessErr
			}
			if uid.String() != claims.UserID {
				return shared.NewUnauthorizedError("Session user mismatch")
			}
			c.Locals(LocalUserIDKey, uid)
			c.Locals(LocalSessionIDKey, sid)
			return c.Next()
		}

		rawSession := strings.TrimSpace(c.Cookies(SessionCookieName))
		if rawSession == "" {
			return shared.NewUnauthorizedError("Authentication required")
		}

		uid, sid, csrfToken, err := sessions.ValidateSessionByToken(c.Context(), rawSession)
		if err != nil {
			return err
		}

		if isStateChangingMethod(c.Method()) {
			headerCSRF := strings.TrimSpace(c.Get(CSRFHeaderName))
			if headerCSRF == "" || !shared.ConstantTimeEqual(headerCSRF, csrfToken) {
				return shared.NewForbiddenError("Invalid or missing CSRF token")
			}
		}

		c.Locals(LocalUserIDKey, uid)
		c.Locals(LocalSessionIDKey, sid)
		return c.Next()
	}
}

func AuthUserID(c fiber.Ctx) (uuid.UUID, error) {
	uid, ok := c.Locals(LocalUserIDKey).(uuid.UUID)
	if !ok || uid == uuid.Nil {
		return uuid.Nil, shared.NewUnauthorizedError("Authentication required")
	}
	return uid, nil
}

func AuthSessionID(c fiber.Ctx) (uuid.UUID, error) {
	sid, ok := c.Locals(LocalSessionIDKey).(uuid.UUID)
	if !ok || sid == uuid.Nil {
		return uuid.Nil, shared.NewUnauthorizedError("Authentication required")
	}
	return sid, nil
}

func isStateChangingMethod(method string) bool {
	switch method {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
		return true
	default:
		return false
	}
}
