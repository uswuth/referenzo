package profiles

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/shared"
)

type ProfileController struct {
	Service   ProfileServiceInterface `di.inject:"profiles.service"`
	Validator *shared.Validator       `di.inject:"shared.validator"`
}

func (ctrl *ProfileController) Me(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.GetPersonal(c.Context(), userID)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *ProfileController) UpdateMe(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[UpdateProfileRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.UpdatePersonal(c.Context(), userID, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *ProfileController) UpdateMyAddress(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[UpdateAddressRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.UpdateAddress(c.Context(), userID, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *ProfileController) GetPublic(c fiber.Ctx) error {
	targetID, err := shared.ParseUUIDParam(c.Params("id"), "user id")
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.GetPublic(c.Context(), targetID)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}
