package geography

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"referenzo/backend/internal/shared"
)

const (
	defaultDatasetPath = "./data/geo/countries+states+cities.json"
	seedSource         = "dr5hn/countries-states-cities-database"
	seedLicense        = "ODbL-1.0"
	seedVersion        = "dr5hn-master"
)

type GeographySeeder struct {
	Repo   GeographyRepositoryInterface `di.inject:"geography.repository"`
	Logger *slog.Logger                 `di.inject:"platform.logger"`
}

func (s *GeographySeeder) Name() string {
	return "geography"
}

func datasetPath() string {
	if p := strings.TrimSpace(os.Getenv("GEO_DATASET_PATH")); p != "" {
		return p
	}
	return defaultDatasetPath
}

// Seed streams the downloaded dr5hn countries+states+cities.json dataset and
// inserts only countries whose ISO2 code is not yet present. Existing records
// are left untouched.
func (s *GeographySeeder) Seed(ctx context.Context) (shared.SeedResult, error) {
	path := datasetPath()
	f, err := os.Open(path)
	if err != nil {
		return shared.SeedResult{Module: s.Name()}, fmt.Errorf("open geography dataset %q: %w", path, err)
	}
	defer func() { _ = f.Close() }()

	dec := json.NewDecoder(f)
	tok, err := dec.Token()
	if err != nil {
		return shared.SeedResult{Module: s.Name()}, fmt.Errorf("parse geography dataset start: %w", err)
	}
	if delim, ok := tok.(json.Delim); !ok || delim != '[' {
		return shared.SeedResult{Module: s.Name()}, fmt.Errorf("parse geography dataset: expected top-level JSON array")
	}

	countries, states, cities, err := s.Repo.SeedMissingCountriesStream(ctx, seedSource, seedLicense, seedVersion, func(consume func(ImportCountryInput) error) error {
		for dec.More() {
			var item ImportCountryInput
			if err := dec.Decode(&item); err != nil {
				return fmt.Errorf("decode geography dataset entry: %w", err)
			}
			if err := consume(item); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return shared.SeedResult{Module: s.Name()}, err
	}
	if countries == 0 {
		if s.Logger != nil {
			s.Logger.Info("seed skipped (already seeded)", "module", s.Name(), "source", seedSource)
		}
		return shared.SeedResult{
			Module:  s.Name(),
			Skipped: true,
			Summary: "all dataset countries already present",
		}, nil
	}

	summary := fmt.Sprintf("inserted %d countries, %d states, %d cities from %s", countries, states, cities, seedSource)
	if s.Logger != nil {
		s.Logger.Info("seed completed", "module", s.Name(), "source", seedSource, "countries", countries, "states", states, "cities", cities)
	}
	return shared.SeedResult{
		Module:  s.Name(),
		Skipped: false,
		Summary: summary,
	}, nil
}
