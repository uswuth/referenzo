//go:build e2e_postgres

package server

import (
	"fmt"

	"referenzo/backend/internal/modules/desktopauth"
	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/platform/testdb"
)

// LoadTestDatabaseURL reads and validates TEST_DATABASE_URL using the shared
// internal/platform/testdb guard. It never falls back to DATABASE_URL.
func LoadTestDatabaseURL() (string, error) {
	return testdb.LoadTestDatabaseURL()
}

// VerifyTestTarget confirms the active server connection targets local
// PostgreSQL 17.x database referenzo_test as role referenzo.
func (s *Server) VerifyTestTarget() error {
	return testdb.VerifyConnectedTarget(s.app.DB)
}

// CleanupDesktopAuthE2E removes only the specific desktop auth transactions
// and session rows created by an E2E test in FK-safe order. It refuses to run
// against any database other than verified local referenzo_test, and never
// deletes seeded user accounts.
func (s *Server) CleanupDesktopAuthE2E(txIDs, sessionIDs []string) error {
	if err := testdb.VerifyConnectedTarget(s.app.DB); err != nil {
		return fmt.Errorf("refusing E2E cleanup on non-test database: %w", err)
	}
	db := s.app.DB
	if len(sessionIDs) > 0 {
		if err := db.Where("session_id IN ?", sessionIDs).Delete(&sessions.AuthenticationEvent{}).Error; err != nil {
			return fmt.Errorf("cleanup authentication_events: %w", err)
		}
		if err := db.Where("session_id IN ?", sessionIDs).Delete(&sessions.RefreshToken{}).Error; err != nil {
			return fmt.Errorf("cleanup refresh_tokens: %w", err)
		}
		if err := db.Where("session_id IN ?", sessionIDs).Delete(&sessions.SessionDevice{}).Error; err != nil {
			return fmt.Errorf("cleanup session_devices: %w", err)
		}
		if err := db.Where("id IN ?", sessionIDs).Delete(&sessions.Session{}).Error; err != nil {
			return fmt.Errorf("cleanup sessions: %w", err)
		}
	}
	if len(txIDs) > 0 {
		if err := db.Where("id IN ?", txIDs).Delete(&desktopauth.DesktopAuthTransaction{}).Error; err != nil {
			return fmt.Errorf("cleanup desktop_auth_transactions: %w", err)
		}
	}
	return nil
}
