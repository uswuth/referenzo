package app_test

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/modules/desktopauth"
	"referenzo/backend/internal/modules/sessions"
)

func assertDesktopSecurityHeaders(t *testing.T, resp *http.Response, label string) {
	t.Helper()
	if got := resp.Header.Get("Cache-Control"); got != "no-store" {
		t.Fatalf("%s: expected Cache-Control=no-store, got %q", label, got)
	}
	if got := resp.Header.Get("Referrer-Policy"); got != "no-referrer" {
		t.Fatalf("%s: expected Referrer-Policy=no-referrer, got %q", label, got)
	}
	if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("%s: expected X-Content-Type-Options=nosniff, got %q", label, got)
	}
}

func TestDesktopAuthHTTP_CSRFHeadersAndCrossClientIsolation(t *testing.T) {
	application := newTestApp(t, ":memory:")
	defer func() { _ = application.Shutdown(context.Background()) }()

	webCookies, _, csrfToken := registerVerifyAndLogin(t, application, "Ada Lovelace", "ada.desktop@referenzo.dev", "StrongSecret123!")

	verifier := "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])
	state := strings.Repeat("s", 36)
	redirectURI := "http://127.0.0.1:54321/oauth/callback"

	// 1. Existing web auth route preserves default Referrer-Policy (strict-origin-when-cross-origin).
	webCheckResp, _ := doReq(t, application, http.MethodGet, "/api/v1/sessions", nil, webCookies, nil)
	if got := webCheckResp.Header.Get("Referrer-Policy"); got != "strict-origin-when-cross-origin" {
		t.Fatalf("expected web route Referrer-Policy=strict-origin-when-cross-origin, got %q", got)
	}

	// 2. Authorize returns 201 with desktop security headers.
	authResp, authRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/desktop/authorize", desktopauth.AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         redirectURI,
		CodeChallenge:       challenge,
		CodeChallengeMethod: desktopauth.PKCEMethodS256,
		State:               state,
	}, nil, nil)
	if authResp.StatusCode != http.StatusCreated {
		t.Fatalf("authorize expected 201, got %d: %s", authResp.StatusCode, string(authRaw))
	}
	assertDesktopSecurityHeaders(t, authResp, "authorize")

	var authEnv envelope[desktopauth.AuthorizeResponse]
	if err := json.Unmarshal(authRaw, &authEnv); err != nil {
		t.Fatalf("unmarshal authorize: %v", err)
	}
	txID := authEnv.Data.TransactionID

	// 3. Unauthenticated GET /transactions/:id is rejected by middleware with 401 AND still has no-referrer.
	unauthResp, _ := doReq(t, application, http.MethodGet, "/api/v1/auth/desktop/transactions/"+txID, nil, nil, nil)
	if unauthResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated get tx expected 401, got %d", unauthResp.StatusCode)
	}
	assertDesktopSecurityHeaders(t, unauthResp, "unauthenticated get tx")

	// 4. Cookie-authenticated approve/deny without CSRF token return 403 WITH no-referrer.
	for _, action := range []string{"approve", "deny"} {
		noCSRFResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/desktop/transactions/"+txID+"/"+action, nil, webCookies, nil)
		if noCSRFResp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s without CSRF expected 403, got %d", action, noCSRFResp.StatusCode)
		}
		assertDesktopSecurityHeaders(t, noCSRFResp, action+" without CSRF")

		badCSRFResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/desktop/transactions/"+txID+"/"+action, nil, webCookies, map[string]string{
			middleware.CSRFHeaderName: "wrong-csrf-token",
		})
		if badCSRFResp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s with bad CSRF expected 403, got %d", action, badCSRFResp.StatusCode)
		}
		assertDesktopSecurityHeaders(t, badCSRFResp, action+" with bad CSRF")
	}

	// 5. Cookie-authenticated approve WITH valid CSRF succeeds and echoes state once.
	approveResp, approveRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/desktop/transactions/"+txID+"/approve", nil, webCookies, map[string]string{
		middleware.CSRFHeaderName: csrfToken,
	})
	if approveResp.StatusCode != http.StatusOK {
		t.Fatalf("approve expected 200, got %d: %s", approveResp.StatusCode, string(approveRaw))
	}
	assertDesktopSecurityHeaders(t, approveResp, "approve")

	var approveEnv envelope[desktopauth.CallbackResponse]
	if err := json.Unmarshal(approveRaw, &approveEnv); err != nil {
		t.Fatalf("unmarshal approve: %v", err)
	}
	parsedCB, err := url.Parse(approveEnv.Data.RedirectURL)
	if err != nil {
		t.Fatalf("parse callback url: %v", err)
	}
	code := parsedCB.Query().Get("code")
	if code == "" || parsedCB.Query().Get("state") != state {
		t.Fatalf("unexpected callback url: %s", approveEnv.Data.RedirectURL)
	}

	// 6. Exchange code for desktop tokens.
	exResp, exRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/desktop/exchange", desktopauth.ExchangeRequest{
		Code:         code,
		CodeVerifier: verifier,
		ClientID:     sessions.ClientIDDesktop,
		RedirectURI:  redirectURI,
	}, nil, nil)
	if exResp.StatusCode != http.StatusOK {
		t.Fatalf("exchange expected 200, got %d: %s", exResp.StatusCode, string(exRaw))
	}
	assertDesktopSecurityHeaders(t, exResp, "exchange")

	var exEnv envelope[desktopauth.DesktopTokenResponse]
	if err := json.Unmarshal(exRaw, &exEnv); err != nil {
		t.Fatalf("unmarshal exchange: %v", err)
	}
	desktopRefresh := exEnv.Data.RefreshToken
	if exEnv.Data.RefreshExpiresAt.IsZero() || !exEnv.Data.RefreshExpiresAt.After(time.Now().UTC()) {
		t.Fatalf("exchange expected future non-zero refresh_expires_at, got %v", exEnv.Data.RefreshExpiresAt)
	}

	// Extract web refresh cookie value.
	var webRefreshValue string
	for _, c := range webCookies {
		if c.Name == middleware.RefreshCookieName {
			webRefreshValue = c.Value
			break
		}
	}
	if webRefreshValue == "" {
		t.Fatal("missing web refresh cookie")
	}

	// 7. Cross-client refresh isolation:
	// 7a. Desktop refresh token rejected on web /api/v1/auth/refresh.
	desktopOnWebResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/refresh", nil, []*http.Cookie{
		{Name: middleware.RefreshCookieName, Value: desktopRefresh},
	}, nil)
	if desktopOnWebResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("desktop token on web refresh expected 401, got %d", desktopOnWebResp.StatusCode)
	}

	// 7b. Web refresh token rejected on desktop /api/v1/auth/desktop/refresh.
	webOnDesktopResp, _ := doReq(t, application, http.MethodPost, "/api/v1/auth/desktop/refresh", desktopauth.DesktopRefreshRequest{
		RefreshToken: webRefreshValue,
	}, nil, nil)
	if webOnDesktopResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("web token on desktop refresh expected 401, got %d", webOnDesktopResp.StatusCode)
	}
	assertDesktopSecurityHeaders(t, webOnDesktopResp, "web token on desktop refresh")

	// 8. Both original refresh tokens must still work on their own endpoints (and return real expiry).
	desktopRefResp, desktopRefRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/desktop/refresh", desktopauth.DesktopRefreshRequest{
		RefreshToken: desktopRefresh,
	}, nil, nil)
	if desktopRefResp.StatusCode != http.StatusOK {
		t.Fatalf("desktop refresh expected 200, got %d: %s", desktopRefResp.StatusCode, string(desktopRefRaw))
	}
	assertDesktopSecurityHeaders(t, desktopRefResp, "desktop refresh")
	var desktopRefEnv envelope[desktopauth.DesktopTokenResponse]
	if err := json.Unmarshal(desktopRefRaw, &desktopRefEnv); err != nil {
		t.Fatalf("unmarshal desktop refresh: %v", err)
	}
	if desktopRefEnv.Data.RefreshExpiresAt.IsZero() || !desktopRefEnv.Data.RefreshExpiresAt.After(time.Now().UTC()) {
		t.Fatalf("desktop refresh expected future non-zero refresh_expires_at, got %v", desktopRefEnv.Data.RefreshExpiresAt)
	}

	webRefResp, webRefRaw := doReq(t, application, http.MethodPost, "/api/v1/auth/refresh", nil, webCookies, nil)
	if webRefResp.StatusCode != http.StatusOK {
		t.Fatalf("web refresh expected 200, got %d: %s", webRefResp.StatusCode, string(webRefRaw))
	}
}
