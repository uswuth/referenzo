package geography

import (
	"strconv"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/shared"
)

type GeographyController struct {
	Service GeographyServiceInterface `di.inject:"geography.service"`
}

func (ctrl *GeographyController) Countries(c fiber.Ctx) error {
	limit, _ := strconv.Atoi(c.Query("limit", "250"))
	items, err := ctrl.Service.SearchCountries(c.Context(), c.Query("q"), limit)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *GeographyController) CountryByISO2(c fiber.Ctx) error {
	item, err := ctrl.Service.GetCountryByISO2(c.Context(), c.Params("iso2"))
	if err != nil {
		return err
	}
	return shared.OK(c, item)
}

func (ctrl *GeographyController) States(c fiber.Ctx) error {
	limit, _ := strconv.Atoi(c.Query("limit", "200"))
	items, err := ctrl.Service.ListStates(c.Context(), c.Params("iso2"), c.Query("q"), limit)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *GeographyController) Cities(c fiber.Ctx) error {
	stateID, err := strconv.ParseUint(c.Params("stateId"), 10, 64)
	if err != nil || stateID == 0 {
		return shared.NewBadRequestError("Invalid state id")
	}
	limit, _ := strconv.Atoi(c.Query("limit", "200"))
	items, err := ctrl.Service.ListCities(c.Context(), uint(stateID), c.Query("q"), limit)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *GeographyController) PostalCodes(c fiber.Ctx) error {
	iso2 := c.Query("country_code")
	if iso2 == "" {
		return shared.NewBadRequestError("country_code query parameter is required")
	}
	limit, _ := strconv.Atoi(c.Query("limit", "50"))
	var cityID *uint
	if rawCityID := c.Query("city_id"); rawCityID != "" {
		parsed, err := strconv.ParseUint(rawCityID, 10, 64)
		if err != nil || parsed == 0 {
			return shared.NewBadRequestError("Invalid city_id query parameter")
		}
		v := uint(parsed)
		cityID = &v
	}
	items, err := ctrl.Service.SearchPostalCodes(c.Context(), iso2, c.Query("q"), cityID, limit)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *GeographyController) Timezones(c fiber.Ctx) error {
	iso2 := c.Query("country_code")
	if iso2 == "" {
		return shared.NewBadRequestError("country_code query parameter is required")
	}
	items, err := ctrl.Service.ListTimezones(c.Context(), iso2)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}
