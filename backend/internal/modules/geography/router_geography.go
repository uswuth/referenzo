package geography

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *GeographyController) {
	group := router.Group("/geography")
	group.Get("/countries", ctrl.Countries)
	group.Get("/countries/:iso2", ctrl.CountryByISO2)
	group.Get("/countries/:iso2/states", ctrl.States)
	group.Get("/states/:stateId/cities", ctrl.Cities)
	group.Get("/postal-codes", ctrl.PostalCodes)
	group.Get("/timezones", ctrl.Timezones)
}
