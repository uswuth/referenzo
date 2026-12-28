package app_test

import (
	"context"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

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
		AppName:            "referenzo-test",
		AppVersion:         "0.1.0",
		Env:                "test",
		Host:               "127.0.0.1",
		Port:               "0",
		LogLevel:           "error",
		CORSOrigins:        []string{"http://localhost:5173"},
		DBMaxOpenConns:     8,
		DBMaxIdleConns:     4,
		JWTSecret:          "test-secret-key-must-be-at-least-32-bytes-long",
		JWTIssuer:          "referenzo",
		JWTAudience:        "referenzo-api",
		AbsoluteSessionTTL: 90 * 24 * time.Hour,
		CookieSameSite:     "Lax",
	}

	application, err := app.NewTestAppWithPostgres(t, cfg)
	if err != nil {
		t.Fatalf("app.New failed: %v", err)
	}
	app.CleanupTestData(t, application.DB)
	defer func() {
		app.CleanupTestData(t, application.DB)
		_ = application.Shutdown(context.Background())
	}()

	ctx := context.Background()

	// First run should seed geography and mcp_agent_catalog; dev_account is skipped in test env.
	first, err := application.RunSeeds(ctx)
	if err != nil {
		t.Fatalf("first RunSeeds failed: %v", err)
	}
	if len(first) != 3 || first[0].Module != "geography" || first[0].Skipped || first[1].Module != "mcp_agent_catalog" || first[1].Skipped || first[2].Module != "dev_account" || !first[2].Skipped {
		t.Fatalf("expected geography and mcp_agent_catalog seeded and dev_account skipped on first run, got %+v", first)
	}

	// Verify server-hosted catalog list & SVG icon endpoints work.
	catResp, err := application.Fiber.Test(httptest.NewRequest("GET", "/api/v1/agent-catalog", nil))
	if err != nil || catResp.StatusCode != 200 {
		t.Fatalf("expected 200 on /api/v1/agent-catalog, got resp=%v err=%v", catResp, err)
	}
	catBody, _ := io.ReadAll(catResp.Body)
	if !strings.Contains(string(catBody), "/api/v1/agent-catalog/claude-code/icon") {
		t.Fatalf("expected claude-code icon URL in catalog response, got %s", string(catBody))
	}

	iconResp, err := application.Fiber.Test(httptest.NewRequest("GET", "/api/v1/agent-catalog/claude-code/icon", nil))
	if err != nil || iconResp.StatusCode != 200 {
		t.Fatalf("expected 200 on /api/v1/agent-catalog/claude-code/icon, got resp=%v err=%v", iconResp, err)
	}
	if ct := iconResp.Header.Get("Content-Type"); !strings.Contains(ct, "image/svg+xml") {
		t.Fatalf("expected image/svg+xml content-type, got %q", ct)
	}
	iconBody, _ := io.ReadAll(iconResp.Body)
	if !strings.Contains(string(iconBody), "<svg") {
		t.Fatalf("expected SVG markup from icon endpoint")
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

	// Second run should skip because all records already exist.
	second, err := application.RunSeeds(ctx)
	if err != nil {
		t.Fatalf("second RunSeeds failed: %v", err)
	}
	if len(second) != 3 || second[0].Module != "geography" || !second[0].Skipped || second[1].Module != "mcp_agent_catalog" || !second[1].Skipped || second[2].Module != "dev_account" || !second[2].Skipped {
		t.Fatalf("expected all seeders skipped on second run, got %+v", second)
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
