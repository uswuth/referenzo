package sessions

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/shared"
)

type SessionController struct {
	Service SessionServiceInterface `di.inject:"sessions.service"`
}

func (ctrl *SessionController) List(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	sessionID, err := middleware.AuthSessionID(c)
	if err != nil {
		return err
	}

	items, err := ctrl.Service.ListActive(c.Context(), userID, sessionID)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *SessionController) Revoke(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	targetID, err := shared.ParseUUIDParam(c.Params("id"), "session id")
	if err != nil {
		return err
	}

	if err := ctrl.Service.Revoke(c.Context(), targetID, userID); err != nil {
		return err
	}
	ctrl.Service.Audit(c.Context(), userID.String(), targetID.String(), "session_revoked", "success", c.IP(), c.Get("User-Agent"), "")
	return shared.OK(c, fiber.Map{"revoked": true, "id": targetID.String()})
}

func (ctrl *SessionController) RevokeAll(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	if err := ctrl.Service.RevokeAll(c.Context(), userID); err != nil {
		return err
	}
	ctrl.Service.Audit(c.Context(), userID.String(), "", "logout_all", "success", c.IP(), c.Get("User-Agent"), "")
	return shared.OK(c, fiber.Map{"revoked_all": true})
}
