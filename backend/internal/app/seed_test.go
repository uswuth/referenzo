package app_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/modules/geography"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

func TestRunSeedsIsIdempotentAndSeedsOnlyMissingCountries(t *testing.T) {
	datasetFile := filepath.Join(t.TempDir(), "countries+states+cities.json")
	fixture := `[
		{
			"id": 101,
			"name": "India",
			"iso2": "IN",
			"iso3": "IND",
			"phonecode": "91",
			"currency": "INR",
			"native": "भारत",
			"emoji": "🇮🇳",
			"timezones": [{"zoneName": "Asia/Kolkata", "gmtOffset": 19800}],
			"states": [
				{
					"id": 4035,
					"name": "Tamil Nadu",
					"iso2": "TN",
					"cities": [
						{"id": 131518, "name": "Chennai", "latitude": "13.0827", "longitude": "80.2707"}
					]
				}
			]
		},
		{
			"id": 1,
			"name": "Afghanistan",
			"iso2": "AF",
			"iso3": "AFG",
			"phonecode": "93",
			"currency": "AFN",
			"native": "افغانستان",
			"emoji": "🇦🇫",
			"timezones": [{"zoneName": "Asia/Kabul", "gmtOffset": 16200}],
			"states": [
				{
					"id": 3901,
					"name": "Badakhshan",
					"iso2": "BDS",
					"cities": [
						{"id": 52, "name": "Ashkāsham", "latitude": "36.68333000", "longitude": "71.53333000"}
					]
				}
			]
		}
	]`
	if err := os.WriteFile(datasetFile, []byte(fixture), 0o600); err != nil {
		t.Fatalf("write dataset fixture: %v", err)
	}
	t.Setenv("GEO_DATASET_PATH", datasetFile)

	cfg := config.Config{
		AppName:        "referenzo-test",
		AppVersion:     "0.1.0",
		Env:            "test",
		Host:           "127.0.0.1",
		Port:           "0",
		LogLevel:       "error",
		DBDriver:       "sqlite",
		DatabasePath:   filepath.Join(t.TempDir(), "seed-test.db"),
		CORSOrigins:    []string{"http://localhost:5173"},
		DBMaxOpenConns: 1,
		DBMaxIdleConns: 1,
		JWTSecret:      "test-secret-key-must-be-at-least-32-bytes-long",
		JWTIssuer:      "referenzo",
		JWTAudience:    "referenzo-api",
		CookieSameSite: "Lax",
	}

	application, err := app.New(cfg)
	if err != nil {
		t.Fatalf("app.New failed: %v", err)
	}
	defer func() { _ = application.Shutdown(context.Background()) }()

	ctx := context.Background()

	// First run should seed from dataset.
	first, err := application.RunSeeds(ctx)
	if err != nil {
		t.Fatalf("first RunSeeds failed: %v", err)
	}
	if len(first) != 1 || first[0].Module != "geography" || first[0].Skipped {
		t.Fatalf("expected geography to be seeded on first run, got %+v", first)
	}

	// Verify dr5hn state "iso2" code was mapped to State.StateCode.
	repo, err := shared.Resolve[geography.GeographyRepositoryInterface](shared.BeanGeographyRepository)
	if err != nil {
		t.Fatalf("resolve geography repo failed: %v", err)
	}
	af, err := repo.FindCountryByISO2(ctx, "AF")
	if err != nil {
		t.Fatalf("FindCountryByISO2(AF) failed: %v", err)
	}
	states, err := repo.ListStatesByCountry(ctx, af.ID, "", 10)
	if err != nil || len(states) != 1 || states[0].StateCode != "BDS" {
		t.Fatalf("expected state code BDS, got states=%+v err=%v", states, err)
	}

	// Second run should skip because all dataset countries already exist.
	second, err := application.RunSeeds(ctx)
	if err != nil {
		t.Fatalf("second RunSeeds failed: %v", err)
	}
	if len(second) != 1 || second[0].Module != "geography" || !second[0].Skipped {
		t.Fatalf("expected geography to be skipped on second run, got %+v", second)
	}

	// Passing a mix of an existing country (IN) and a new country (NZ) should insert only NZ.
	cCnt, sCnt, ctCnt, err := repo.SeedMissingCountries(ctx, "test", "ODbL-1.0", "v2", []geography.ImportCountryInput{
		{Name: "India", ISO2: "IN", ISO3: "IND", PhoneCode: "91", Currency: "INR"},
		{Name: "New Zealand", ISO2: "NZ", ISO3: "NZL", PhoneCode: "64", Currency: "NZD"},
	})
	if err != nil {
		t.Fatalf("SeedMissingCountries failed: %v", err)
	}
	if cCnt != 1 || sCnt != 0 || ctCnt != 0 {
		t.Fatalf("expected only 1 new country inserted, got countries=%d states=%d cities=%d", cCnt, sCnt, ctCnt)
	}
}
