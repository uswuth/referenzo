package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"time"

	"referenzo/backend/internal/modules/geography"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
)

func main() {
	filePath := flag.String("file", "", "Path to dr5hn countries+states+cities.json dataset")
	version := flag.String("version", "manual", "Dataset version identifier")
	license := flag.String("license", "ODbL-1.0", "Dataset license identifier")
	timeout := flag.Duration("timeout", 5*time.Minute, "Import operation timeout")
	flag.Parse()

	if *filePath == "" {
		fmt.Fprintln(os.Stderr, "usage: geo-import -file <path/to/countries+states+cities.json> [-version v1] [-license ODbL-1.0] [-timeout 5m]")
		os.Exit(1)
	}

	f, err := os.Open(*filePath)
	if err != nil {
		fmt.Fprintf(os.Stderr, "open dataset: %v\n", err)
		os.Exit(1)
	}
	defer func() { _ = f.Close() }()

	dec := json.NewDecoder(f)
	tok, err := dec.Token()
	if err != nil {
		fmt.Fprintf(os.Stderr, "parse dataset JSON start: %v\n", err)
		os.Exit(1)
	}
	if delim, ok := tok.(json.Delim); !ok || delim != '[' {
		fmt.Fprintln(os.Stderr, "parse dataset JSON: expected top-level JSON array")
		os.Exit(1)
	}

	ctx, cancel := context.WithTimeout(context.Background(), *timeout)
	defer cancel()

	cfg := config.Load()
	db, err := database.New(database.Options{
		Driver:          cfg.DBDriver,
		URL:             cfg.DatabaseURL,
		Path:            cfg.DatabasePath,
		MaxOpenConns:    cfg.DBMaxOpenConns,
		MaxIdleConns:    cfg.DBMaxIdleConns,
		ConnMaxLifetime: cfg.DBConnMaxLife,
		LogLevel:        cfg.LogLevel,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "connect database: %v\n", err)
		os.Exit(1)
	}
	defer func() { _ = database.Close(db) }()

	if err := database.Migrate(db,
		&geography.Country{},
		&geography.CountryCallingCode{},
		&geography.State{},
		&geography.County{},
		&geography.City{},
		&geography.PostalCode{},
		&geography.Timezone{},
		&geography.CountryTimezone{},
		&geography.GeoImport{},
	); err != nil {
		fmt.Fprintf(os.Stderr, "migrate geography tables: %v\n", err)
		os.Exit(1)
	}

	repo := &geography.GeographyRepository{DB: db}
	summary, err := repo.ReplaceDatasetStream(ctx, "dr5hn/countries-states-cities-database", *license, *version, func(consume func(geography.ImportCountryInput) error) error {
		for dec.More() {
			var item geography.ImportCountryInput
			if err := dec.Decode(&item); err != nil {
				return fmt.Errorf("parse dataset JSON item: %w", err)
			}
			if err := consume(item); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "import failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("Imported %d countries, %d states, %d cities (version=%s, license=%s)\n",
		summary.CountryCnt, summary.StateCnt, summary.CityCnt, summary.Version, summary.License)
}
