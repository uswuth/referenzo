package app

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"referenzo/backend/internal/platform/config"
)

// newTestApp boots an isolated SQLite-backed Application inside t.TempDir()
// and registers automatic shutdown via t.Cleanup.
func newTestApp(t *testing.T, dbFilename string) *Application {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), dbFilename)
	cfg := config.Config{
		AppName:               "referenzo",
		AppVersion:            "0.1.0",
		Env:                   "test",
		Host:                  "127.0.0.1",
		Port:                  "0",
		LogLevel:              "error",
		DBDriver:              "sqlite",
		DatabasePath:          dbPath,
		CORSOrigins:           []string{"http://localhost:5173"},
		DBMaxOpenConns:        1,
		DBMaxIdleConns:        1,
		DBConnMaxLife:         time.Minute,
		JWTSecret:             "test-secret-key-for-referenzo-integration-123456",
		JWTIssuer:             "referenzo-test",
		JWTAudience:           "referenzo-test-api",
		AccessTokenTTL:        15 * time.Minute,
		SessionTTL:            24 * time.Hour,
		AbsoluteSessionTTL:    90 * 24 * time.Hour,
		RefreshTokenTTL:       24 * time.Hour,
		CookieSameSite:        "Lax",
		AuthMaxFailedAttempts: 5,
		AuthLockoutDuration:   15 * time.Minute,
		AuthRateLimitPerMin:   100,
		MCPStaleThreshold:     5 * time.Minute,
		MCPReaperInterval:     time.Minute,
		MCPReaperEnabled:      false,
		MCPActivityRetention:  24 * time.Hour,
	}

	application, err := New(cfg)
	if err != nil {
		t.Fatalf("app.New failed: %v", err)
	}
	t.Cleanup(func() {
		_ = application.Shutdown(context.Background())
	})
	return application
}

// doJSONRequest executes an HTTP request against the Fiber test harness with
// JSON encoding, optional headers, and automatic X-CSRF-Token forwarding.
func doJSONRequest(t *testing.T, application *Application, method, path string, body any, headers map[string]string, cookies []*http.Cookie) (*http.Response, []byte) {
	t.Helper()
	var buf io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		buf = bytes.NewReader(raw)
	}
	req := httptest.NewRequest(method, path, buf)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	for _, ck := range cookies {
		req.AddCookie(ck)
		if ck.Name == "rfz_csrf" && method != http.MethodGet {
			req.Header.Set("X-CSRF-Token", ck.Value)
		}
	}
	resp, err := application.Fiber.Test(req)
	if err != nil {
		t.Fatalf("%s %s failed: %v", method, path, err)
	}
	rawResp, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	return resp, rawResp
}

func loginTestUserCookies(t *testing.T, application *Application, email, password string) []*http.Cookie {
	t.Helper()
	resp, raw := doJSONRequest(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
		"email":    email,
		"password": password,
	}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("login expected 200, got %d: %s", resp.StatusCode, string(raw))
	}
	return resp.Cookies()
}
