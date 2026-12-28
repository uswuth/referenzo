package desktopauth

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/shared"
)

type DesktopAuthController struct {
	Service   DesktopAuthServiceInterface `di.inject:"desktopauth.service"`
	Validator *shared.Validator           `di.inject:"shared.validator"`
}

func setNoStoreHeaders(c fiber.Ctx) {
	c.Set("Cache-Control", "no-store")
	c.Set("Pragma", "no-cache")
	c.Set("Referrer-Policy", "no-referrer")
	c.Set("X-Content-Type-Options", "nosniff")
}

func (ctrl *DesktopAuthController) Authorize(c fiber.Ctx) error {
	setNoStoreHeaders(c)
	req, err := shared.BindAndValidate[AuthorizeRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	res, err := ctrl.Service.Authorize(c.Context(), req)
	if err != nil {
		return err
	}
	return shared.Created(c, res)
}

func (ctrl *DesktopAuthController) GetTransaction(c fiber.Ctx) error {
	setNoStoreHeaders(c)
	txID, err := shared.ParseUUIDParam(c.Params("id"), "transaction id")
	if err != nil {
		return err
	}
	meta, err := ctrl.Service.GetTransaction(c.Context(), txID)
	if err != nil {
		return err
	}
	return shared.OK(c, meta)
}

func (ctrl *DesktopAuthController) Approve(c fiber.Ctx) error {
	setNoStoreHeaders(c)
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	txID, err := shared.ParseUUIDParam(c.Params("id"), "transaction id")
	if err != nil {
		return err
	}
	res, err := ctrl.Service.Approve(c.Context(), txID, userID, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return err
	}
	return shared.OK(c, res)
}

func (ctrl *DesktopAuthController) Deny(c fiber.Ctx) error {
	setNoStoreHeaders(c)
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	txID, err := shared.ParseUUIDParam(c.Params("id"), "transaction id")
	if err != nil {
		return err
	}
	res, err := ctrl.Service.Deny(c.Context(), txID, userID, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return err
	}
	return shared.OK(c, res)
}

func (ctrl *DesktopAuthController) Exchange(c fiber.Ctx) error {
	setNoStoreHeaders(c)
	req, err := shared.BindAndValidate[ExchangeRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	tokens, err := ctrl.Service.Exchange(c.Context(), req, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return err
	}
	return shared.OK(c, tokens)
}

func (ctrl *DesktopAuthController) Refresh(c fiber.Ctx) error {
	setNoStoreHeaders(c)
	req, err := shared.BindAndValidate[DesktopRefreshRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	tokens, err := ctrl.Service.Refresh(c.Context(), req, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return err
	}
	return shared.OK(c, tokens)
}
