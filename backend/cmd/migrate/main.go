package main

import (
	"fmt"
	"os"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
)

func main() {
	cfg := config.Load()
	db, err := database.New(database.Options{
		URL:             cfg.DatabaseURL,
		MaxOpenConns:    cfg.DBMaxOpenConns,
		MaxIdleConns:    cfg.DBMaxIdleConns,
		ConnMaxLifetime: cfg.DBConnMaxLife,
		LogLevel:        cfg.LogLevel,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "open database failed: %v\n", err)
		os.Exit(1)
	}
	defer func() {
		_ = database.Close(db)
	}()

	if err := database.Migrate(db, app.AllModels()...); err != nil {
		fmt.Fprintf(os.Stderr, "auto-migrate failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Println("GORM AutoMigrate completed successfully.")
}
