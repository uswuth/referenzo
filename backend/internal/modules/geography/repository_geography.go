package geography

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"gorm.io/gorm"
)

func escapeLike(raw string) string {
	r := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return r.Replace(raw)
}

type GeographyRepositoryInterface interface {
	SearchCountries(ctx context.Context, query string, limit int) ([]Country, error)
	FindCountryByISO2(ctx context.Context, iso2 string) (*Country, error)
	ListStatesByCountry(ctx context.Context, countryID uint, query string, limit int) ([]State, error)
	ListCitiesByState(ctx context.Context, stateID uint, query string, limit int) ([]City, error)
	SearchPostalCodes(ctx context.Context, countryID uint, query string, cityID *uint, limit int) ([]PostalCode, error)
	ListTimezonesByCountry(ctx context.Context, countryID uint) ([]Timezone, error)
	ReplaceDataset(ctx context.Context, source, license, version string, rows []ImportCountryInput) (*GeoImport, error)
	SeedMissingCountries(ctx context.Context, source, license, version string, rows []ImportCountryInput) (int, int, int, error)
	SeedMissingCountriesStream(ctx context.Context, source, license, version string, stream func(consume func(ImportCountryInput) error) error) (int, int, int, error)
}

type GeographyRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *GeographyRepository) SearchCountries(ctx context.Context, query string, limit int) ([]Country, error) {
	items := make([]Country, 0)
	tx := r.DB.WithContext(ctx).Model(&Country{})
	if q := strings.TrimSpace(query); q != "" {
		like := "%" + escapeLike(q) + "%"
		upperLike := "%" + escapeLike(strings.ToUpper(q)) + "%"
		tx = tx.Where("name LIKE ? ESCAPE '\\' OR iso2 LIKE ? ESCAPE '\\' OR iso3 LIKE ? ESCAPE '\\'", like, upperLike, upperLike)
	}
	err := tx.Order("name ASC").Limit(limit).Find(&items).Error
	return items, err
}

func (r *GeographyRepository) FindCountryByISO2(ctx context.Context, iso2 string) (*Country, error) {
	var c Country
	if err := r.DB.WithContext(ctx).First(&c, "iso2 = ?", strings.ToUpper(strings.TrimSpace(iso2))).Error; err != nil {
		return nil, err
	}
	return &c, nil
}

func (r *GeographyRepository) ListStatesByCountry(ctx context.Context, countryID uint, query string, limit int) ([]State, error) {
	items := make([]State, 0)
	tx := r.DB.WithContext(ctx).Where("country_id = ?", countryID)
	if q := strings.TrimSpace(query); q != "" {
		tx = tx.Where("name LIKE ? ESCAPE '\\'", "%"+escapeLike(q)+"%")
	}
	err := tx.Order("name ASC").Limit(limit).Find(&items).Error
	return items, err
}

func (r *GeographyRepository) ListCitiesByState(ctx context.Context, stateID uint, query string, limit int) ([]City, error) {
	items := make([]City, 0)
	tx := r.DB.WithContext(ctx).Where("state_id = ?", stateID)
	if q := strings.TrimSpace(query); q != "" {
		tx = tx.Where("name LIKE ? ESCAPE '\\'", "%"+escapeLike(q)+"%")
	}
	err := tx.Order("name ASC").Limit(limit).Find(&items).Error
	return items, err
}

func (r *GeographyRepository) SearchPostalCodes(ctx context.Context, countryID uint, query string, cityID *uint, limit int) ([]PostalCode, error) {
	items := make([]PostalCode, 0)
	tx := r.DB.WithContext(ctx).Where("country_id = ?", countryID)
	if cityID != nil {
		tx = tx.Where("city_id = ?", *cityID)
	}
	if q := strings.TrimSpace(query); q != "" {
		tx = tx.Where("postal_code LIKE ? ESCAPE '\\'", escapeLike(q)+"%")
	}
	err := tx.Order("postal_code ASC").Limit(limit).Find(&items).Error
	return items, err
}

func (r *GeographyRepository) ListTimezonesByCountry(ctx context.Context, countryID uint) ([]Timezone, error) {
	items := make([]Timezone, 0)
	err := r.DB.WithContext(ctx).
		Table("timezones").
		Select("timezones.*").
		Joins("JOIN country_timezones ON country_timezones.timezone_id = timezones.id").
		Where("country_timezones.country_id = ?", countryID).
		Order("timezones.identifier ASC").
		Scan(&items).Error
	return items, err
}

// ReplaceDataset validates and publishes a geographic dataset atomically inside one transaction.
// If any error occurs, the previous valid dataset remains untouched.
func (r *GeographyRepository) ReplaceDataset(ctx context.Context, source, license, version string, rows []ImportCountryInput) (*GeoImport, error) {
	return r.ReplaceDatasetStream(ctx, source, license, version, func(consume func(ImportCountryInput) error) error {
		for _, row := range rows {
			if err := consume(row); err != nil {
				return err
			}
		}
		return nil
	})
}

// ReplaceDatasetStream validates and publishes a streamed geographic dataset atomically inside one transaction.
func (r *GeographyRepository) ReplaceDatasetStream(
	ctx context.Context,
	source, license, version string,
	stream func(consume func(ImportCountryInput) error) error,
) (*GeoImport, error) {
	var summary GeoImport
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, table := range []any{
			&CountryTimezone{},
			&PostalCode{},
			&City{},
			&County{},
			&State{},
			&CountryCallingCode{},
			&Timezone{},
			&Country{},
		} {
			if err := tx.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(table).Error; err != nil {
				return err
			}
		}

		tzCache := make(map[string]uint)
		countryCount := 0
		stateCount := 0
		cityCount := 0

		err := stream(func(in ImportCountryInput) error {
			if err := ctx.Err(); err != nil {
				return err
			}
			c, s, ct, err := insertCountry(tx, tzCache, in)
			if err != nil {
				return err
			}
			countryCount += c
			stateCount += s
			cityCount += ct
			return nil
		})
		if err != nil {
			return err
		}

		summary = GeoImport{
			Source:     source,
			License:    license,
			Version:    version,
			CountryCnt: countryCount,
			StateCnt:   stateCount,
			CityCnt:    cityCount,
			ImportedAt: time.Now().UTC(),
		}
		return tx.Create(&summary).Error
	})
	if err != nil {
		return nil, err
	}
	return &summary, nil
}

// SeedMissingCountries inserts only countries whose ISO2 code is not yet present.
// Existing countries and their related records are left untouched.
func (r *GeographyRepository) SeedMissingCountries(ctx context.Context, source, license, version string, rows []ImportCountryInput) (int, int, int, error) {
	return r.SeedMissingCountriesStream(ctx, source, license, version, func(consume func(ImportCountryInput) error) error {
		for _, row := range rows {
			if err := consume(row); err != nil {
				return err
			}
		}
		return nil
	})
}

// SeedMissingCountriesStream streams a dataset and inserts only countries whose ISO2 code is not yet present.
// Existing countries and their related records are left untouched.
func (r *GeographyRepository) SeedMissingCountriesStream(
	ctx context.Context,
	source, license, version string,
	stream func(consume func(ImportCountryInput) error) error,
) (int, int, int, error) {
	countryCount := 0
	stateCount := 0
	cityCount := 0

	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existingCodes []string
		if err := tx.Model(&Country{}).Pluck("iso2", &existingCodes).Error; err != nil {
			return err
		}
		existing := make(map[string]struct{}, len(existingCodes))
		for _, code := range existingCodes {
			existing[strings.ToUpper(strings.TrimSpace(code))] = struct{}{}
		}

		var existingTZ []Timezone
		if err := tx.Find(&existingTZ).Error; err != nil {
			return err
		}
		tzCache := make(map[string]uint, len(existingTZ))
		for _, tz := range existingTZ {
			tzCache[tz.Identifier] = tz.ID
		}

		err := stream(func(in ImportCountryInput) error {
			if err := ctx.Err(); err != nil {
				return err
			}
			iso2 := strings.ToUpper(strings.TrimSpace(in.ISO2))
			if _, ok := existing[iso2]; ok {
				return nil
			}
			c, s, ct, err := insertCountry(tx, tzCache, in)
			if err != nil {
				return err
			}
			if c > 0 {
				existing[iso2] = struct{}{}
			}
			countryCount += c
			stateCount += s
			cityCount += ct
			return nil
		})
		if err != nil {
			return err
		}

		if countryCount == 0 {
			return nil
		}
		return tx.Create(&GeoImport{
			Source:     source,
			License:    license,
			Version:    version,
			CountryCnt: countryCount,
			StateCnt:   stateCount,
			CityCnt:    cityCount,
			ImportedAt: time.Now().UTC(),
		}).Error
	})
	if err != nil {
		return 0, 0, 0, err
	}
	return countryCount, stateCount, cityCount, nil
}

func insertCountry(tx *gorm.DB, tzCache map[string]uint, in ImportCountryInput) (int, int, int, error) {
	iso2 := strings.ToUpper(strings.TrimSpace(in.ISO2))
	iso3 := strings.ToUpper(strings.TrimSpace(in.ISO3))
	name := strings.TrimSpace(in.Name)
	if len(iso2) != 2 || len(iso3) != 3 || name == "" {
		return 0, 0, 0, nil
	}

	country := Country{
		SourceID:   in.ID,
		ISO2:       iso2,
		ISO3:       iso3,
		Name:       name,
		NativeName: strings.TrimSpace(in.Native),
		FlagEmoji:  strings.TrimSpace(in.Emoji),
		Currency:   strings.TrimSpace(in.Currency),
	}
	if err := tx.Create(&country).Error; err != nil {
		return 0, 0, 0, err
	}

	for idx, rawDial := range strings.Split(in.PhoneCode, ",") {
		dial := strings.TrimSpace(rawDial)
		if dial == "" {
			continue
		}
		if !strings.HasPrefix(dial, "+") {
			dial = "+" + dial
		}
		if err := tx.Create(&CountryCallingCode{
			CountryID: country.ID,
			DialCode:  dial,
			Priority:  idx,
		}).Error; err != nil {
			return 0, 0, 0, err
		}
	}

	for _, tzIn := range in.Timezones {
		zone := strings.TrimSpace(tzIn.ZoneName)
		if zone == "" {
			continue
		}
		tzID, ok := tzCache[zone]
		if !ok {
			tz := Timezone{Identifier: zone, GMTOffset: tzIn.GMTOffset}
			if err := tx.Create(&tz).Error; err != nil {
				return 0, 0, 0, err
			}
			tzID = tz.ID
			tzCache[zone] = tzID
		}
		if err := tx.Create(&CountryTimezone{
			CountryID:  country.ID,
			TimezoneID: tzID,
		}).Error; err != nil {
			return 0, 0, 0, err
		}
	}

	stateCount := 0
	cityCount := 0
	for _, stIn := range in.States {
		stName := strings.TrimSpace(stIn.Name)
		if stName == "" {
			continue
		}
		stateCode := strings.TrimSpace(stIn.ISO2)
		if stateCode == "" {
			stateCode = strings.TrimSpace(stIn.StateCode)
		}
		state := State{
			SourceID:  stIn.ID,
			CountryID: country.ID,
			Name:      stName,
			StateCode: stateCode,
		}
		if err := tx.Create(&state).Error; err != nil {
			return 0, 0, 0, err
		}
		stateCount++

		if len(stIn.Cities) > 0 {
			cities := make([]City, 0, len(stIn.Cities))
			for _, ctIn := range stIn.Cities {
				ctName := strings.TrimSpace(ctIn.Name)
				if ctName == "" {
					continue
				}
				var lat, lng float64
				if rawLat := strings.TrimSpace(ctIn.Latitude); rawLat != "" {
					parsed, parseErr := strconv.ParseFloat(rawLat, 64)
					if parseErr != nil || parsed < -90 || parsed > 90 {
						return 0, 0, 0, fmt.Errorf("invalid latitude %q for city %q", ctIn.Latitude, ctName)
					}
					lat = parsed
				}
				if rawLng := strings.TrimSpace(ctIn.Longitude); rawLng != "" {
					parsed, parseErr := strconv.ParseFloat(rawLng, 64)
					if parseErr != nil || parsed < -180 || parsed > 180 {
						return 0, 0, 0, fmt.Errorf("invalid longitude %q for city %q", ctIn.Longitude, ctName)
					}
					lng = parsed
				}
				stID := state.ID
				cities = append(cities, City{
					SourceID:  ctIn.ID,
					CountryID: country.ID,
					StateID:   &stID,
					Name:      ctName,
					Latitude:  lat,
					Longitude: lng,
				})
			}
			if len(cities) > 0 {
				if err := tx.CreateInBatches(cities, 500).Error; err != nil {
					return 0, 0, 0, err
				}
				cityCount += len(cities)
			}
		}
	}
	return 1, stateCount, cityCount, nil
}
