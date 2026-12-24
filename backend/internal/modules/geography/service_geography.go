package geography

import (
	"context"
	"errors"

	"gorm.io/gorm"

	"referenzo/backend/internal/shared"
)

type GeographyServiceInterface interface {
	SearchCountries(ctx context.Context, query string, limit int) ([]Country, error)
	GetCountryByISO2(ctx context.Context, iso2 string) (*Country, error)
	ListStates(ctx context.Context, iso2, query string, limit int) ([]State, error)
	ListCities(ctx context.Context, stateID uint, query string, limit int) ([]City, error)
	SearchPostalCodes(ctx context.Context, iso2, query string, cityID *uint, limit int) ([]PostalCode, error)
	ListTimezones(ctx context.Context, iso2 string) ([]Timezone, error)
	ImportDataset(ctx context.Context, source, license, version string, rows []ImportCountryInput) (*GeoImport, error)
}

type GeographyService struct {
	Repository GeographyRepositoryInterface `di.inject:"geography.repository"`
}

func (s *GeographyService) SearchCountries(ctx context.Context, query string, limit int) ([]Country, error) {
	items, err := s.Repository.SearchCountries(ctx, query, clampLimit(limit, 250))
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return items, nil
}

func (s *GeographyService) GetCountryByISO2(ctx context.Context, iso2 string) (*Country, error) {
	country, err := s.Repository.FindCountryByISO2(ctx, iso2)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, shared.NewNotFoundError("Country not found")
		}
		return nil, shared.NewInternalError(err)
	}
	return country, nil
}

func (s *GeographyService) ListStates(ctx context.Context, iso2, query string, limit int) ([]State, error) {
	country, err := s.Repository.FindCountryByISO2(ctx, iso2)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, shared.NewNotFoundError("Country not found")
		}
		return nil, shared.NewInternalError(err)
	}
	items, err := s.Repository.ListStatesByCountry(ctx, country.ID, query, clampLimit(limit, 200))
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return items, nil
}

func (s *GeographyService) ListCities(ctx context.Context, stateID uint, query string, limit int) ([]City, error) {
	items, err := s.Repository.ListCitiesByState(ctx, stateID, query, clampLimit(limit, 200))
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return items, nil
}

func (s *GeographyService) SearchPostalCodes(ctx context.Context, iso2, query string, cityID *uint, limit int) ([]PostalCode, error) {
	country, err := s.Repository.FindCountryByISO2(ctx, iso2)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, shared.NewNotFoundError("Country not found")
		}
		return nil, shared.NewInternalError(err)
	}
	items, err := s.Repository.SearchPostalCodes(ctx, country.ID, query, cityID, clampLimit(limit, 50))
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return items, nil
}

func (s *GeographyService) ListTimezones(ctx context.Context, iso2 string) ([]Timezone, error) {
	country, err := s.Repository.FindCountryByISO2(ctx, iso2)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, shared.NewNotFoundError("Country not found")
		}
		return nil, shared.NewInternalError(err)
	}
	items, err := s.Repository.ListTimezonesByCountry(ctx, country.ID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return items, nil
}

func (s *GeographyService) ImportDataset(ctx context.Context, source, license, version string, rows []ImportCountryInput) (*GeoImport, error) {
	if len(rows) == 0 {
		return nil, shared.NewBadRequestError("Geographic dataset is empty")
	}
	summary, err := s.Repository.ReplaceDataset(ctx, source, license, version, rows)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return summary, nil
}

func clampLimit(limit, maxLimit int) int {
	if limit <= 0 || limit > maxLimit {
		return maxLimit
	}
	return limit
}
