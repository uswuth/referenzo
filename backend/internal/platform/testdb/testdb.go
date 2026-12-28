package testdb

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"gorm.io/gorm"

	"referenzo/backend/internal/platform/database"
)

const (
	EnvTestDatabaseURL = "TEST_DATABASE_URL"
	RequiredDBName     = "referenzo_test"
	RequiredPort       = "5432"
	RequiredRole       = "referenzo"
)

// LoadTestDatabaseURL reads TEST_DATABASE_URL strictly from the environment.
// It never falls back to DATABASE_URL.
func LoadTestDatabaseURL() (string, error) {
	raw := strings.TrimSpace(os.Getenv(EnvTestDatabaseURL))
	if raw == "" {
		return "", errors.New("TEST_DATABASE_URL must be set for PostgreSQL tests (never falls back to DATABASE_URL)")
	}
	return ValidateTestDatabaseURL(raw)
}

// ValidateTestDatabaseURL verifies that a DSN targets only the local
// PostgreSQL 17 referenzo_test database on port 5432. Error messages never
// include credentials or the full connection string.
func ValidateTestDatabaseURL(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", errors.New("TEST_DATABASE_URL must not be empty")
	}

	parsed, err := url.Parse(trimmed)
	if err != nil {
		return "", errors.New("TEST_DATABASE_URL is not a valid URL")
	}

	scheme := strings.ToLower(parsed.Scheme)
	if scheme != "postgres" && scheme != "postgresql" {
		return "", fmt.Errorf("TEST_DATABASE_URL scheme must be postgres or postgresql, got %q", parsed.Scheme)
	}

	host := strings.ToLower(parsed.Hostname())
	switch host {
	case "localhost", "127.0.0.1", "::1":
	default:
		return "", fmt.Errorf("TEST_DATABASE_URL host %q is forbidden (must be localhost, 127.0.0.1, or ::1)", host)
	}

	port := parsed.Port()
	if port != RequiredPort {
		return "", fmt.Errorf("TEST_DATABASE_URL port %q is forbidden (must be %s)", port, RequiredPort)
	}

	dbName := strings.TrimPrefix(parsed.Path, "/")
	if dbName != RequiredDBName {
		return "", fmt.Errorf("TEST_DATABASE_URL database %q is forbidden (must be exactly %s)", dbName, RequiredDBName)
	}

	return trimmed, nil
}

// Open connects to the verified local referenzo_test database using the
// production PostgreSQL GORM adapter, confirms the connected database name,
// role, and PostgreSQL major version, migrates the supplied models if any,
// and registers Close cleanup on t.
func Open(t testing.TB, models ...any) *gorm.DB {
	t.Helper()

	dsn, err := LoadTestDatabaseURL()
	if err != nil {
		t.Fatal(err)
	}

	db, err := database.New(database.Options{
		URL:             dsn,
		MaxOpenConns:    8,
		MaxIdleConns:    4,
		ConnMaxLifetime: 5 * time.Minute,
		LogLevel:        "silent",
	})
	if err != nil {
		t.Fatalf("open test postgres database: %v", err)
	}

	if err := VerifyConnectedTarget(db); err != nil {
		_ = database.Close(db)
		t.Fatalf("verify test postgres target: %v", err)
	}

	if len(models) > 0 {
		if err := database.Migrate(db, models...); err != nil {
			_ = database.Close(db)
			t.Fatalf("migrate test postgres schema: %v", err)
		}
	}

	t.Cleanup(func() {
		_ = database.Close(db)
	})
	return db
}

// VerifyConnectedTarget executes read-only checks to confirm the active
// connection is PostgreSQL 17.x on database referenzo_test as role referenzo.
func VerifyConnectedTarget(db *gorm.DB) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var info struct {
		DB      string
		Role    string
		Version string
	}
	if err := db.WithContext(ctx).Raw("SELECT current_database() AS db, current_user AS role, version() AS version").Scan(&info).Error; err != nil {
		return fmt.Errorf("query database identity: %w", err)
	}
	if info.DB != RequiredDBName {
		return fmt.Errorf("connected database is %q, expected %q", info.DB, RequiredDBName)
	}
	if info.Role != RequiredRole {
		return fmt.Errorf("connected role is %q, expected %q", info.Role, RequiredRole)
	}
	if !strings.Contains(info.Version, "PostgreSQL 17.") {
		return fmt.Errorf("connected server is not PostgreSQL 17.x: %q", info.Version)
	}
	return nil
}
