package app_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/modules/geography"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/mailer"
	"referenzo/backend/internal/shared"
)

type envelope[T any] struct {
	Success   bool   `json:"success"`
	Data      T      `json:"data"`
	RequestID string `json:"request_id"`
	Error     *struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error,omitempty"`
}

func newTestApp(t *testing.T, dbPath string) *app.Application {
	t.Helper()
	cfg := config.Config{
		AppName:               "referenzo-test",
		AppVersion:            "0.1.0",
		Env:                   "test",
		Host:                  "127.0.0.1",
		Port:                  "0",
		LogLevel:              "error",
		CORSOrigins:           []string{"http://localhost:5173"},
		ShutdownTimeout:       5 * time.Second,
		DBMaxOpenConns:        8,
		DBMaxIdleConns:        4,
		DBConnMaxLife:         5 * time.Minute,
		JWTSecret:             "test-secret-minimum-32-characters-long",
		JWTIssuer:             "referenzo",
		JWTAudience:           "referenzo-api",
		AccessTokenTTL:        15 * time.Minute,
		SessionTTL:            24 * time.Hour,
		AbsoluteSessionTTL:    90 * 24 * time.Hour,
		RefreshTokenTTL:       72 * time.Hour,
		CookieSameSite:        "Lax",
		AuthMaxFailedAttempts: 3,
		AuthLockoutDuration:   5 * time.Minute,
		AuthRateLimitPerMin:   100,
	}

	application, err := app.NewTestAppWithPostgres(t, cfg)
	if err != nil {
		t.Fatalf("app.New failed: %v", err)
	}
	app.CleanupTestData(t, application.DB)
	t.Cleanup(func() {
		app.CleanupTestData(t, application.DB)
		_ = application.Shutdown(context.Background())
	})
	return application
}

func doReq(t *testing.T, application *app.Application, method, target string, body any, cookies []*http.Cookie, headers map[string]string) (*http.Response, []byte) {
	t.Helper()
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		reader = bytes.NewReader(encoded)
	}
	req := httptest.NewRequest(method, target, reader)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for _, c := range cookies {
		req.AddCookie(c)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := application.Fiber.Test(req)
	if err != nil {
		t.Fatalf("%s %s failed: %v", method, target, err)
	}
	defer func() { _ = resp.Body.Close() }()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response: %v", err)
	}
	return resp, raw
}

func cookieValue(cookies []*http.Cookie, name string) string {
	for _, c := range cookies {
		if c.Name == name {
			return c.Value
		}
	}
	return ""
}

func registerVerifyAndLogin(t *testing.T, application *app.Application, fullName, email, password string) ([]*http.Cookie, string, string) {
	t.Helper()
	regResp, regRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/register", map[string]string{
		"full_name":    fullName,
		"display_name": fullName,
		"email":        email,
		"password":     password,
	}, nil, nil)
	if regResp.StatusCode != http.StatusCreated {
		t.Fatalf("register failed (%d): %s", regResp.StatusCode, string(regRaw))
	}
	if strings.Contains(string(regRaw), "token_preview") || strings.Contains(string(regRaw), "access_token") {
		t.Fatalf("register response must not leak token material: %s", string(regRaw))
	}

	mailClient, err := shared.Resolve[*mailer.MemoryMailer](shared.BeanMailer)
	if err != nil {
		t.Fatalf("resolve memory mailer: %v", err)
	}
	verifToken := mailClient.LastToken(email, "verification")
	if verifToken == "" {
		t.Fatalf("expected verification token in mailer for %s", email)
	}

	verResp, verRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/verify-email", map[string]string{
		"token": verifToken,
	}, nil, nil)
	if verResp.StatusCode != http.StatusOK {
		t.Fatalf("verify email failed (%d): %s", verResp.StatusCode, string(verRaw))
	}

	loginResp, loginRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
		"email":    email,
		"password": password,
	}, nil, nil)
	if loginResp.StatusCode != http.StatusOK {
		t.Fatalf("login failed (%d): %s", loginResp.StatusCode, string(loginRaw))
	}

	var loginEnv envelope[map[string]string]
	_ = json.Unmarshal(loginRaw, &loginEnv)
	if _, hasAccess := loginEnv.Data["access_token"]; hasAccess {
		t.Fatalf("login response must not expose access_token in JSON body: %s", string(loginRaw))
	}
	if _, hasCSRF := loginEnv.Data["csrf_token"]; hasCSRF {
		t.Fatalf("login response must not expose csrf_token in JSON body: %s", string(loginRaw))
	}
	cookies := loginResp.Cookies()
	return cookies, cookieValue(cookies, "rfz_session"), cookieValue(cookies, "rfz_csrf")
}

func TestIdentityAuthSessionsCSRFAndRefreshRotation(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "auth.db")
	application := newTestApp(t, dbPath)
	defer func() { _ = application.Shutdown(context.Background()) }()

	// 1. Register user — unverified login must be blocked (403)
	regResp, regRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/register", map[string]string{
		"full_name":    "Ada Lovelace",
		"display_name": "Ada",
		"email":        "ada@referenzo.dev",
		"password":     "SuperSecret123!",
	}, nil, nil)
	if regResp.StatusCode != http.StatusCreated {
		t.Fatalf("register failed (%d): %s", regResp.StatusCode, string(regRaw))
	}
	if strings.Contains(string(regRaw), "preview") {
		t.Fatalf("register response must not expose token previews: %s", string(regRaw))
	}

	unverifiedLogin, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
		"email":    "ada@referenzo.dev",
		"password": "SuperSecret123!",
	}, nil, nil)
	if unverifiedLogin.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for unverified login, got %d", unverifiedLogin.StatusCode)
	}

	// Verify email from MemoryMailer and login
	mailClient, err := shared.Resolve[*mailer.MemoryMailer](shared.BeanMailer)
	if err != nil {
		t.Fatalf("resolve mailer: %v", err)
	}
	verifToken := mailClient.LastToken("ada@referenzo.dev", "verification")
	verResp, verRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/verify-email", map[string]string{
		"token": verifToken,
	}, nil, nil)
	if verResp.StatusCode != http.StatusOK {
		t.Fatalf("verify email failed (%d): %s", verResp.StatusCode, string(verRaw))
	}

	loginResp, loginRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
		"email":    "ada@referenzo.dev",
		"password": "SuperSecret123!",
	}, nil, nil)
	if loginResp.StatusCode != http.StatusOK {
		t.Fatalf("login failed (%d): %s", loginResp.StatusCode, string(loginRaw))
	}
	var loginEnv envelope[map[string]string]
	_ = json.Unmarshal(loginRaw, &loginEnv)
	if _, hasAccess := loginEnv.Data["access_token"]; hasAccess {
		t.Fatalf("login response must not expose access_token in JSON body: %s", string(loginRaw))
	}
	if _, hasCSRF := loginEnv.Data["csrf_token"]; hasCSRF {
		t.Fatalf("login response must not expose csrf_token in JSON body: %s", string(loginRaw))
	}
	if loginResp.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("expected Cache-Control: no-store on login response, got %q", loginResp.Header.Get("Cache-Control"))
	}
	cookies := loginResp.Cookies()
	accessToken := cookieValue(cookies, "rfz_session")
	csrfToken := cookieValue(cookies, "rfz_csrf")
	if accessToken == "" || csrfToken == "" {
		t.Fatalf("expected rfz_session and rfz_csrf cookies on login")
	}

	// 2. Cookie-authenticated state change WITHOUT CSRF must fail with 403
	noCSRFResp, _ := doReq(t, application, http.MethodPut, "/api/v1/profiles/me", map[string]string{
		"full_name":    "Ada Lovelace",
		"display_name": "Ada L.",
	}, cookies, nil)
	if noCSRFResp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 when CSRF header missing, got %d", noCSRFResp.StatusCode)
	}

	// 3. Cookie-authenticated state change WITH CSRF succeeds & updates profile
	withCSRFResp, withCSRFRaw := doReq(t, application, http.MethodPut, "/api/v1/profiles/me", map[string]string{
		"full_name":    "Ada Lovelace",
		"display_name": "Ada L.",
		"phone_number": "+14155552671",
	}, cookies, map[string]string{"X-CSRF-Token": csrfToken})
	if withCSRFResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 with CSRF token, got %d: %s", withCSRFResp.StatusCode, string(withCSRFRaw))
	}

	// 4. Refresh rotation works and does not leak tokens in JSON; reusing old refresh token revokes session family
	refResp, refRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/refresh", nil, cookies, nil)
	if refResp.StatusCode != http.StatusOK {
		t.Fatalf("refresh failed (%d): %s", refResp.StatusCode, string(refRaw))
	}
	var refEnv envelope[map[string]string]
	_ = json.Unmarshal(refRaw, &refEnv)
	if _, hasAccess := refEnv.Data["access_token"]; hasAccess {
		t.Fatalf("refresh response must not expose access_token in JSON body: %s", string(refRaw))
	}
	if _, hasCSRF := refEnv.Data["csrf_token"]; hasCSRF {
		t.Fatalf("refresh response must not expose csrf_token in JSON body: %s", string(refRaw))
	}

	reuseResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/refresh", nil, cookies, nil)
	if reuseResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 on refresh token reuse, got %d", reuseResp.StatusCode)
	}

	// Old session cookie must now fail because server-side session was revoked on token reuse!
	revokedSessResp, _ := doReq(t, application, http.MethodGet, "/api/v1/profiles/me", nil, cookies, nil)
	if revokedSessResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected revoked session to reject old session cookie with 401, got %d", revokedSessResp.StatusCode)
	}

	// 5. Progressive throttling after 3 failed logins applies identically to existing and nonexistent accounts
	for i := 0; i < 3; i++ {
		badLogin, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
			"email":    "ada@referenzo.dev",
			"password": "wrong-password",
		}, nil, nil)
		if badLogin.StatusCode != http.StatusUnauthorized {
			t.Fatalf("expected 401 on failed login #%d, got %d", i+1, badLogin.StatusCode)
		}
		badUnknown, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
			"email":    "nobody@referenzo.dev",
			"password": "wrong-password",
		}, nil, nil)
		if badUnknown.StatusCode != http.StatusUnauthorized {
			t.Fatalf("expected 401 on unknown email login #%d, got %d", i+1, badUnknown.StatusCode)
		}
	}
	lockedResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
		"email":    "ada@referenzo.dev",
		"password": "SuperSecret123!",
	}, nil, nil)
	if lockedResp.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("expected 429 progressive throttle after 3 failed attempts, got %d", lockedResp.StatusCode)
	}
	lockedUnknown, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/login", map[string]string{
		"email":    "nobody@referenzo.dev",
		"password": "any-password",
	}, nil, nil)
	if lockedUnknown.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("expected 429 for unknown email after 3 failed attempts to prevent enumeration, got %d", lockedUnknown.StatusCode)
	}
}

func TestSecurityRecheckFixes(t *testing.T) {
	application := newTestApp(t, ":memory:")
	defer func() { _ = application.Shutdown(context.Background()) }()

	// H-04: Reject form-encoded login/register with 415 Unsupported Media Type
	formReq := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader("Email=a@b.com&Password=secret"))
	formReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	formResp, err := application.Fiber.Test(formReq)
	if err != nil {
		t.Fatalf("form request failed: %v", err)
	}
	_ = formResp.Body.Close()
	if formResp.StatusCode != http.StatusUnsupportedMediaType {
		t.Fatalf("expected 415 for form-encoded login, got %d", formResp.StatusCode)
	}

	// H-07: Resend verification works for pending account and returns generic accepted
	regResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/register", map[string]string{
		"full_name":    "Linus Torvalds",
		"display_name": "Linus",
		"email":        "linus@referenzo.dev",
		"password":     "KernelSecret123!",
	}, nil, nil)
	if regResp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 on register, got %d", regResp.StatusCode)
	}
	resendResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/resend-verification", map[string]string{
		"email": "linus@referenzo.dev",
	}, nil, nil)
	if resendResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on resend-verification, got %d", resendResp.StatusCode)
	}

	cookies, _, csrf := registerVerifyAndLogin(t, application, "Alan Turing", "alan@referenzo.dev", "EnigmaSecret123!")

	// H-05: Reject non-http(s) profile_image schemes
	for _, badURL := range []string{
		"javascript:alert(1)",
		"data:image/svg+xml;base64,PHN2Zy8+",
		"file:///C:/Windows/win.ini",
		"ftp://example.com/a.png",
	} {
		badImgResp, _ := doReq(t, application, http.MethodPatch, "/api/v1/profiles/me", map[string]string{
			"profile_image": badURL,
		}, cookies, map[string]string{"X-CSRF-Token": csrf})
		if badImgResp.StatusCode != http.StatusUnprocessableEntity {
			t.Fatalf("expected 422 for profile_image %q, got %d", badURL, badImgResp.StatusCode)
		}
	}

	// H-02: Partial profile/address update preserves omitted optional fields
	setFullResp, _ := doReq(t, application, http.MethodPatch, "/api/v1/profiles/me", map[string]string{
		"username":      "alanturing",
		"phone_number":  "+14155552671",
		"profile_image": "https://cdn.example.com/alan.png",
	}, cookies, map[string]string{"X-CSRF-Token": csrf})
	if setFullResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 setting full profile fields, got %d", setFullResp.StatusCode)
	}

	partialResp, partialRaw := doReq(t, application, http.MethodPut, "/api/v1/profiles/me", map[string]string{
		"display_name": "Alan T.",
	}, cookies, map[string]string{"X-CSRF-Token": csrf})
	if partialResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on partial profile update, got %d: %s", partialResp.StatusCode, string(partialRaw))
	}
	var profEnv envelope[map[string]any]
	_ = json.Unmarshal(partialRaw, &profEnv)
	if profEnv.Data["username"] != "alanturing" || profEnv.Data["phone_number"] != "+14155552671" || profEnv.Data["profile_image"] != "https://cdn.example.com/alan.png" {
		t.Fatalf("expected omitted optional profile fields to be preserved, got: %s", string(partialRaw))
	}

	// R-01: Explicit empty username "" clears username, while invalid short username "ab" is rejected (422)
	shortUserResp, _ := doReq(t, application, http.MethodPatch, "/api/v1/profiles/me", map[string]string{
		"username": "ab",
	}, cookies, map[string]string{"X-CSRF-Token": csrf})
	if shortUserResp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 for short username, got %d", shortUserResp.StatusCode)
	}
	clearUserResp, clearUserRaw := doReq(t, application, http.MethodPatch, "/api/v1/profiles/me", map[string]string{
		"username": "",
	}, cookies, map[string]string{"X-CSRF-Token": csrf})
	if clearUserResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 clearing username with empty string, got %d: %s", clearUserResp.StatusCode, string(clearUserRaw))
	}
	var clearedEnv envelope[map[string]any]
	_ = json.Unmarshal(clearUserRaw, &clearedEnv)
	if _, exists := clearedEnv.Data["username"]; exists && clearedEnv.Data["username"] != nil {
		t.Fatalf("expected username to be cleared, got: %s", string(clearUserRaw))
	}

	// H-09: /profiles/me and /sessions include Cache-Control: no-store and object-src 'none' CSP
	for _, path := range []string{"/api/v1/profiles/me", "/api/v1/sessions"} {
		resp, _ := doReq(t, application, http.MethodGet, path, nil, cookies, nil)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("expected 200 on %s, got %d", path, resp.StatusCode)
		}
		if resp.Header.Get("Cache-Control") != "no-store" {
			t.Fatalf("expected Cache-Control: no-store on %s, got %q", path, resp.Header.Get("Cache-Control"))
		}
		if !strings.Contains(resp.Header.Get("Content-Security-Policy"), "object-src 'none'") {
			t.Fatalf("expected object-src 'none' in CSP on %s, got %q", path, resp.Header.Get("Content-Security-Policy"))
		}
	}

	// H-12: /health returns only minimal fields (no runtime/goroutines/DSN)
	healthResp, healthRaw := doReq(t, application, http.MethodGet, "/api/v1/health", nil, nil, nil)
	if healthResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on /health, got %d", healthResp.StatusCode)
	}
	var healthEnv envelope[map[string]any]
	_ = json.Unmarshal(healthRaw, &healthEnv)
	if len(healthEnv.Data) != 5 {
		t.Fatalf("expected exactly 5 minimal fields in /health, got %d: %s", len(healthEnv.Data), string(healthRaw))
	}
	for _, forbiddenKey := range []string{"go_version", "goroutines", "uptime", "platform", "dsn"} {
		if _, found := healthEnv.Data[forbiddenKey]; found {
			t.Fatalf("unexpected runtime field %q in /health: %s", forbiddenKey, string(healthRaw))
		}
	}

	// Address partial update preserves omitted fields
	_, _ = doReq(t, application, http.MethodPut, "/api/v1/profiles/me/address", map[string]string{
		"country_id":  "GB",
		"city_id":     "London",
		"postal_code": "SW1A 1AA",
	}, cookies, map[string]string{"X-CSRF-Token": csrf})
	addrPartResp, addrPartRaw := doReq(t, application, http.MethodPatch, "/api/v1/profiles/me/address", map[string]string{
		"postal_code": "EC1A 1BB",
	}, cookies, map[string]string{"X-CSRF-Token": csrf})
	if addrPartResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on partial address update, got %d", addrPartResp.StatusCode)
	}
	var addrEnv envelope[map[string]string]
	_ = json.Unmarshal(addrPartRaw, &addrEnv)
	if addrEnv.Data["country_id"] != "GB" || addrEnv.Data["city_id"] != "London" || addrEnv.Data["postal_code"] != "EC1A 1BB" {
		t.Fatalf("expected partial address update to preserve country_id/city_id, got: %s", string(addrPartRaw))
	}

	// H-06: TrustProxy config validation rejects empty or wildcard CIDRs
	badProxyCfg := config.Config{
		Env:                "development",
		JWTSecret:          "test-secret-minimum-32-characters-long",
		AbsoluteSessionTTL: 90 * 24 * time.Hour,
		TrustProxy:         true,
	}
	if err := badProxyCfg.Validate(); err == nil {
		t.Fatal("expected TrustProxy=true with empty TrustedProxies to fail validation")
	}
	badProxyCfg.TrustedProxies = []string{"0.0.0.0/0"}
	if err := badProxyCfg.Validate(); err == nil {
		t.Fatal("expected TrustProxy=true with 0.0.0.0/0 to fail validation")
	}
	badProxyCfg.TrustedProxies = []string{"127.0.0.1/32"}
	if err := badProxyCfg.Validate(); err != nil {
		t.Fatalf("expected valid TrustedProxies 127.0.0.1/32 to pass validation, got %v", err)
	}
}

func TestPasswordResetRevokesAllSessionsAndCredentialsVersion(t *testing.T) {
	application := newTestApp(t, ":memory:")
	defer func() { _ = application.Shutdown(context.Background()) }()

	cookies, _, _ := registerVerifyAndLogin(t, application, "Grace Hopper", "grace@referenzo.dev", "InitialSecret123!")

	forgotResp, forgotRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/forgot-password", map[string]string{
		"email": "grace@referenzo.dev",
	}, nil, nil)
	if forgotResp.StatusCode != http.StatusOK {
		t.Fatalf("forgot password failed (%d): %s", forgotResp.StatusCode, string(forgotRaw))
	}
	if strings.Contains(string(forgotRaw), "reset_token_preview") {
		t.Fatalf("forgot password response leaked reset token: %s", string(forgotRaw))
	}

	mailClient, err := shared.Resolve[*mailer.MemoryMailer](shared.BeanMailer)
	if err != nil {
		t.Fatalf("resolve mailer: %v", err)
	}
	resetToken := mailClient.LastToken("grace@referenzo.dev", "password_reset")
	if resetToken == "" {
		t.Fatal("expected password reset token in mailer")
	}

	resetResp, resetRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/reset-password", map[string]string{
		"token":        resetToken,
		"new_password": "NewStrongPassword123!",
	}, nil, nil)
	if resetResp.StatusCode != http.StatusOK {
		t.Fatalf("reset password failed (%d): %s", resetResp.StatusCode, string(resetRaw))
	}

	// Old session cookie must be rejected immediately after password reset
	meResp, _ := doReq(t, application, http.MethodGet, "/api/v1/profiles/me", nil, cookies, nil)
	if meResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for pre-reset session after password reset, got %d", meResp.StatusCode)
	}
}

func TestPanicRecoverySecurityHeadersAndProductionConfigValidation(t *testing.T) {
	application := newTestApp(t, ":memory:")
	defer func() { _ = application.Shutdown(context.Background()) }()

	application.Fiber.Get("/api/v1/__panic_test", func(_ fiber.Ctx) error {
		panic("simulated handler panic")
	})

	panicResp, panicRaw := doReq(t, application, http.MethodGet, "/api/v1/__panic_test", nil, nil, nil)
	if panicResp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500 on recovered panic, got %d: %s", panicResp.StatusCode, string(panicRaw))
	}
	if panicResp.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("expected nosniff security header, got %q", panicResp.Header.Get("X-Content-Type-Options"))
	}
	if panicResp.Header.Get("X-Frame-Options") != "DENY" {
		t.Fatalf("expected X-Frame-Options DENY, got %q", panicResp.Header.Get("X-Frame-Options"))
	}

	// Server remains healthy after recovered panic
	healthResp, _ := doReq(t, application, http.MethodGet, "/api/v1/health", nil, nil, nil)
	if healthResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on health after panic recovery, got %d", healthResp.StatusCode)
	}

	badProd := config.Config{
		Env:          "production",
		JWTSecret:    "short",
		CookieSecure: false,
	}
	if err := badProd.Validate(); err == nil {
		t.Fatal("expected production config validation to fail for weak secret and insecure cookie")
	}
}

func TestGeographyImportAndLookup(t *testing.T) {
	application := newTestApp(t, ":memory:")
	defer func() { _ = application.Shutdown(context.Background()) }()

	geoSvc, err := shared.Resolve[*geography.GeographyService](shared.BeanGeographyService)
	if err != nil {
		t.Fatalf("resolve geography service: %v", err)
	}

	summary, err := geoSvc.ImportDataset(context.Background(), "dr5hn", "ODbL-1.0", "2026.1", []geography.ImportCountryInput{
		{
			ID:        101,
			Name:      "India",
			ISO2:      "IN",
			ISO3:      "IND",
			PhoneCode: "91",
			Currency:  "INR",
			Emoji:     "IN",
			Timezones: []struct {
				ZoneName  string `json:"zoneName"`
				GMTOffset int    `json:"gmtOffset"`
			}{{ZoneName: "Asia/Kolkata", GMTOffset: 19800}},
			States: []struct {
				ID        int64  `json:"id"`
				Name      string `json:"name"`
				ISO2      string `json:"iso2"`
				StateCode string `json:"state_code"`
				Cities    []struct {
					ID        int64  `json:"id"`
					Name      string `json:"name"`
					Latitude  string `json:"latitude"`
					Longitude string `json:"longitude"`
				} `json:"cities"`
			}{
				{
					ID:        4026,
					Name:      "Karnataka",
					StateCode: "KA",
					Cities: []struct {
						ID        int64  `json:"id"`
						Name      string `json:"name"`
						Latitude  string `json:"latitude"`
						Longitude string `json:"longitude"`
					}{{ID: 57836, Name: "Bengaluru", Latitude: "12.9716", Longitude: "77.5946"}},
				},
			},
		},
	})
	if err != nil || summary.CountryCnt != 1 || summary.StateCnt != 1 || summary.CityCnt != 1 {
		t.Fatalf("unexpected import summary: %+v err=%v", summary, err)
	}

	for _, q := range []string{"Ind", "ind", "IND"} {
		cResp, cRaw := doReq(t, application, http.MethodGet, "/api/v1/geography/countries?q="+q, nil, nil, nil)
		if cResp.StatusCode != http.StatusOK {
			t.Fatalf("countries lookup (%s) failed (%d): %s", q, cResp.StatusCode, string(cRaw))
		}
		var cEnv envelope[[]map[string]any]
		_ = json.Unmarshal(cRaw, &cEnv)
		if len(cEnv.Data) != 1 {
			t.Fatalf("expected 1 country for query %q, got %d", q, len(cEnv.Data))
		}
	}

	// LIKE wildcard escaping: "%" should NOT match "India"
	wildResp, wildRaw := doReq(t, application, http.MethodGet, "/api/v1/geography/countries?q=%25", nil, nil, nil)
	if wildResp.StatusCode != http.StatusOK {
		t.Fatalf("wildcard lookup failed (%d): %s", wildResp.StatusCode, string(wildRaw))
	}
	var wildEnv envelope[[]map[string]any]
	_ = json.Unmarshal(wildRaw, &wildEnv)
	if len(wildEnv.Data) != 0 {
		t.Fatalf("expected 0 results for literal %% query, got %d", len(wildEnv.Data))
	}

	sResp, sRaw := doReq(t, application, http.MethodGet, "/api/v1/geography/countries/IN/states?q=karnataka", nil, nil, nil)
	if sResp.StatusCode != http.StatusOK {
		t.Fatalf("states lookup failed (%d): %s", sResp.StatusCode, string(sRaw))
	}
	var sEnv envelope[[]map[string]any]
	_ = json.Unmarshal(sRaw, &sEnv)
	if len(sEnv.Data) != 1 {
		t.Fatalf("expected 1 state for lowercase query 'karnataka', got %d", len(sEnv.Data))
	}
	stateID, ok := sEnv.Data[0]["ID"].(float64)
	if !ok {
		t.Fatalf("expected numeric state ID in response, got %+v", sEnv.Data[0])
	}
	ctResp, ctRaw := doReq(t, application, http.MethodGet, fmt.Sprintf("/api/v1/geography/states/%d/cities?q=bengaluru", int(stateID)), nil, nil, nil)
	if ctResp.StatusCode != http.StatusOK {
		t.Fatalf("cities lookup failed (%d): %s", ctResp.StatusCode, string(ctRaw))
	}
	var ctEnv envelope[[]map[string]any]
	_ = json.Unmarshal(ctRaw, &ctEnv)
	if len(ctEnv.Data) != 1 {
		t.Fatalf("expected 1 city for lowercase query 'bengaluru', got %d", len(ctEnv.Data))
	}
}

func TestWorkspacesTenantIsolationAndMcpAgents(t *testing.T) {
	application := newTestApp(t, ":memory:")
	defer func() { _ = application.Shutdown(context.Background()) }()

	ownerCookies, _, ownerCSRF := registerVerifyAndLogin(t, application, "Owner User", "owner@referenzo.dev", "OwnerSecret123!")
	ownerHeaders := map[string]string{"X-CSRF-Token": ownerCSRF}

	outsiderCookies, _, _ := registerVerifyAndLogin(t, application, "Outsider User", "outsider@referenzo.dev", "OutsiderSecret123!")

	// Create workspace as Owner
	wsResp, wsRaw := doReq(t, application, http.MethodPost, "/api/v1/workspaces", map[string]string{
		"name":        "Core Platform",
		"description": "Primary context engineering workspace",
	}, ownerCookies, ownerHeaders)
	if wsResp.StatusCode != http.StatusCreated {
		t.Fatalf("create workspace failed (%d): %s", wsResp.StatusCode, string(wsRaw))
	}
	var wsEnv envelope[map[string]any]
	_ = json.Unmarshal(wsRaw, &wsEnv)
	wsID := wsEnv.Data["id"].(string)

	// Outsider must receive 403 on workspace read & agent listing (tenant isolation)
	forbidResp, _ := doReq(t, application, http.MethodGet, "/api/v1/workspaces/"+wsID, nil, outsiderCookies, nil)
	if forbidResp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for outsider workspace access, got %d", forbidResp.StatusCode)
	}

	// Register MCP Agent as Owner
	agentResp, agentRaw := doReq(t, application, http.MethodPost, "/api/v1/workspaces/"+wsID+"/agents", map[string]any{
		"name":         "Claude Desktop Harness",
		"transport":    "stdio",
		"symbol_key":   "prism",
		"accent_color": "#3B82F6",
		"scopes":       []string{"context:read", "nodes:inspect"},
	}, ownerCookies, ownerHeaders)
	if agentResp.StatusCode != http.StatusCreated {
		t.Fatalf("register mcp agent failed (%d): %s", agentResp.StatusCode, string(agentRaw))
	}
	var agentEnv envelope[struct {
		Agent  map[string]any `json:"agent"`
		Secret string         `json:"secret"`
	}]
	_ = json.Unmarshal(agentRaw, &agentEnv)
	agentID := agentEnv.Data.Agent["id"].(string)
	secret1 := agentEnv.Data.Secret

	mcpSvc, err := shared.Resolve[*mcpagents.McpAgentService](shared.BeanMcpAgentService)
	if err != nil {
		t.Fatalf("resolve mcp agent service: %v", err)
	}
	if _, scopes, authErr := mcpSvc.AuthenticateSecret(context.Background(), secret1); authErr != nil || len(scopes) != 2 {
		t.Fatalf("expected valid MCP secret with 2 scopes, got scopes=%v err=%v", scopes, authErr)
	}

	// Rotate credential: old secret invalidated, new secret valid
	rotResp, rotRaw := doReq(t, application, http.MethodPost, "/api/v1/workspaces/"+wsID+"/agents/"+agentID+"/rotate-credential", nil, ownerCookies, ownerHeaders)
	if rotResp.StatusCode != http.StatusOK {
		t.Fatalf("rotate credential failed (%d): %s", rotResp.StatusCode, string(rotRaw))
	}
	var rotEnv envelope[struct {
		Secret string `json:"secret"`
	}]
	_ = json.Unmarshal(rotRaw, &rotEnv)
	secret2 := rotEnv.Data.Secret

	if _, _, oldErr := mcpSvc.AuthenticateSecret(context.Background(), secret1); oldErr == nil {
		t.Fatal("expected old rotated MCP secret to be rejected")
	}
	if _, _, newErr := mcpSvc.AuthenticateSecret(context.Background(), secret2); newErr != nil {
		t.Fatalf("expected new rotated MCP secret to succeed: %v", newErr)
	}

	// Revoke agent: new secret immediately rejected
	revResp, _ := doReq(t, application, http.MethodPost, "/api/v1/workspaces/"+wsID+"/agents/"+agentID+"/revoke", nil, ownerCookies, ownerHeaders)
	if revResp.StatusCode != http.StatusOK {
		t.Fatalf("revoke agent failed: %d", revResp.StatusCode)
	}
	if _, _, revErr := mcpSvc.AuthenticateSecret(context.Background(), secret2); revErr == nil {
		t.Fatal("expected revoked MCP agent secret to be rejected")
	}
}
