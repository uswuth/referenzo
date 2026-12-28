//go:build e2e_postgres

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"referenzo/backend/pkg/server"
	"referenzo/desktop/internal/auth"
)

func reserveFreeLoopbackPort(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("reserve free port: %v", err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	_ = ln.Close()
	return strconv.Itoa(port)
}

func waitForBackendHealth(t *testing.T, baseURL string) {
	t.Helper()
	client := &http.Client{Timeout: time.Second}
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		resp, err := client.Get(baseURL + "/health")
		if err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode == http.StatusOK {
				return
			}
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("backend did not become healthy at %s/health", baseURL)
}

func cookieVal(jar *cookiejar.Jar, rawURL, name string) string {
	u, err := url.Parse(rawURL)
	if err != nil {
		return ""
	}
	for _, c := range jar.Cookies(u) {
		if c.Name == name {
			return c.Value
		}
	}
	return ""
}

func doJSONReq(t *testing.T, client *http.Client, method, fullURL string, body any, headers map[string]string) (int, []byte) {
	t.Helper()
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		reader = bytes.NewReader(encoded)
	}
	req, err := http.NewRequest(method, fullURL, reader)
	if err != nil {
		t.Fatalf("build request %s %s: %v", method, fullURL, err)
	}
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("request %s %s failed: %v", method, fullURL, err)
	}
	defer func() { _ = resp.Body.Close() }()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response %s %s: %v", method, fullURL, err)
	}
	return resp.StatusCode, raw
}

func TestDesktopAuthE2E_RealBackendLifecycle(t *testing.T) {
	testDSN, err := server.LoadTestDatabaseURL()
	if err != nil {
		t.Fatal(err)
	}

	port := reserveFreeLoopbackPort(t)
	webBaseURL := "http://127.0.0.1:5173"
	apiBaseURL := "http://127.0.0.1:" + port + "/api/v1"

	cfg := server.Config{
		AppName:               "referenzo",
		AppVersion:            "0.1.0",
		Env:                   "development",
		Host:                  "127.0.0.1",
		Port:                  port,
		LogLevel:              "error",
		DatabaseURL:           testDSN,
		CORSOrigins:           []string{webBaseURL},
		DBMaxOpenConns:        8,
		DBMaxIdleConns:        4,
		DBConnMaxLife:         5 * time.Minute,
		JWTSecret:             "e2e-test-secret-key-must-be-at-least-32-bytes",
		JWTIssuer:             "referenzo-e2e",
		JWTAudience:           "referenzo-e2e-api",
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

	t.Chdir("../../backend")

	srv, err := server.New(cfg)
	if err != nil {
		t.Fatalf("server.New: %v", err)
	}
	if err := srv.VerifyTestTarget(); err != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		_ = srv.Shutdown(ctx)
		cancel()
		t.Fatalf("verify test database target: %v", err)
	}

	var trackMu sync.Mutex
	var createdTxIDs []string
	var createdSessionIDs []string
	trackTx := func(id string) {
		if id == "" {
			return
		}
		trackMu.Lock()
		createdTxIDs = append(createdTxIDs, id)
		trackMu.Unlock()
	}
	trackSession := func(id string) {
		if id == "" {
			return
		}
		trackMu.Lock()
		createdSessionIDs = append(createdSessionIDs, id)
		trackMu.Unlock()
	}

	// Register Shutdown first so LIFO t.Cleanup runs row cleanup while DB is open.
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
	})
	t.Cleanup(func() {
		trackMu.Lock()
		txs := append([]string(nil), createdTxIDs...)
		sessions := append([]string(nil), createdSessionIDs...)
		trackMu.Unlock()
		if cleanErr := srv.CleanupDesktopAuthE2E(txs, sessions); cleanErr != nil {
			t.Errorf("cleanup desktop auth E2E rows: %v", cleanErr)
		}
	})
	if err := srv.RunSeeds(context.Background()); err != nil {
		t.Fatalf("srv.RunSeeds: %v", err)
	}

	go func() {
		_ = srv.Start()
	}()
	waitForBackendHealth(t, apiBaseURL)

	// Authenticate the simulated system browser using real web HttpOnly cookies + CSRF.
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookiejar.New: %v", err)
	}
	browserHTTP := &http.Client{Jar: jar, Timeout: 5 * time.Second}
	loginStatus, loginRaw := doJSONReq(t, browserHTTP, http.MethodPost, apiBaseURL+"/auth/login", map[string]string{
		"email":    "admin@referenzo.dev",
		"password": "ReferenzoDev#2026",
	}, nil)
	if loginStatus != http.StatusOK {
		t.Fatalf("web login failed (%d): %s", loginStatus, string(loginRaw))
	}
	var loginEnv struct {
		Data struct {
			SessionID string `json:"session_id"`
		} `json:"data"`
	}
	if err := json.Unmarshal(loginRaw, &loginEnv); err == nil {
		trackSession(loginEnv.Data.SessionID)
	}
	csrfToken := cookieVal(jar, apiBaseURL+"/auth/login", "rfz_csrf")
	if csrfToken == "" {
		t.Fatal("expected rfz_csrf cookie from real backend login")
	}

	simulateConsent := func(action string) testBrowserOpener {
		return testBrowserOpener{fn: func(rawConsentURL string) error {
			parsed, parseErr := url.Parse(rawConsentURL)
			if parseErr != nil {
				return parseErr
			}
			txID := parsed.Query().Get("transaction_id")
			if txID == "" {
				return errors.New("missing transaction_id in consent URL")
			}
			trackTx(txID)

			go func() {
				// 1. Consent UI fetches transaction metadata (must not leak sensitive fields).
				metaStatus, metaRaw := doJSONReq(t, browserHTTP, http.MethodGet, apiBaseURL+"/auth/desktop/transactions/"+txID, nil, nil)
				if metaStatus != http.StatusOK {
					t.Errorf("GET transaction metadata failed (%d): %s", metaStatus, string(metaRaw))
					return
				}
				for _, forbidden := range []string{"code_challenge", "code_hash", `"state"`} {
					if strings.Contains(string(metaRaw), forbidden) {
						t.Errorf("transaction metadata leaked %s: %s", forbidden, string(metaRaw))
					}
				}

				// 2. Consent UI approves/denies with real CSRF token.
				actionStatus, actionRaw := doJSONReq(
					t,
					browserHTTP,
					http.MethodPost,
					apiBaseURL+"/auth/desktop/transactions/"+txID+"/"+action,
					nil,
					map[string]string{"X-CSRF-Token": csrfToken},
				)
				if actionStatus != http.StatusOK {
					t.Errorf("POST transaction %s failed (%d): %s", action, actionStatus, string(actionRaw))
					return
				}

				var cbEnv struct {
					Data struct {
						RedirectURL string `json:"redirect_url"`
					} `json:"data"`
				}
				if err := json.Unmarshal(actionRaw, &cbEnv); err != nil {
					t.Errorf("decode callback response: %v", err)
					return
				}

				// 3. Browser follows loopback redirect to desktop listener.
				cbResp, cbErr := (&http.Client{Timeout: 5 * time.Second}).Get(cbEnv.Data.RedirectURL)
				if cbErr != nil {
					t.Errorf("loopback callback GET failed: %v", cbErr)
					return
				}
				_ = cbResp.Body.Close()
			}()
			return nil
		}}
	}

	store := auth.NewMemoryCredentialStore()
	authCfg := auth.Config{
		ClientID:                  auth.DefaultClientID,
		APIBaseURL:                apiBaseURL,
		WebBaseURL:                webBaseURL,
		AllowInsecureLoopbackHTTP: true,
		AuthTimeout:               10 * time.Second,
		HTTPTimeout:               10 * time.Second,
	}

	// Stage 1: Complete Authorize -> Consent (Approve) -> Callback -> Exchange -> Persist.
	svc1, err := auth.NewDesktopAuthService(authCfg, nil, simulateConsent("approve"), store)
	if err != nil {
		t.Fatalf("NewDesktopAuthService 1: %v", err)
	}
	binding1 := NewDesktopAuthBinding(svc1)

	st := binding1.StartLogin()
	trackSession(st.SessionID)
	if st.State != auth.StateSignedIn || st.UserID == "" || st.SessionID == "" {
		t.Fatalf("expected signed_in after real E2E login, got %+v", st)
	}
	saved1, err := store.Load()
	if err != nil || saved1.RefreshToken == "" {
		t.Fatalf("expected persisted refresh credential, err=%v", err)
	}
	rawSaved, _ := json.Marshal(saved1)
	if strings.Contains(string(rawSaved), "access_token") {
		t.Fatalf("persisted credentials must not include access_token")
	}

	// Stage 2: Simulated restart -> RestoreSession rotates token against real backend.
	svc2, err := auth.NewDesktopAuthService(authCfg, nil, simulateConsent("approve"), store)
	if err != nil {
		t.Fatalf("NewDesktopAuthService 2: %v", err)
	}
	binding2 := NewDesktopAuthBinding(svc2)

	restored := binding2.RestoreSession()
	if restored.State != auth.StateSignedIn || restored.SessionID != st.SessionID || restored.UserID != st.UserID {
		t.Fatalf("expected restored session matching original, got %+v (want session=%s user=%s)", restored, st.SessionID, st.UserID)
	}
	saved2, err := store.Load()
	if err != nil || saved2.RefreshToken == "" || saved2.RefreshToken == saved1.RefreshToken {
		t.Fatalf("expected rotated refresh token on restore, err=%v", err)
	}

	// Stage 3: Explicit RefreshSession rotates again; old token is rejected by real backend.
	refreshed := binding2.RefreshSession()
	if refreshed.State != auth.StateSignedIn {
		t.Fatalf("expected signed_in after refresh, got %+v", refreshed)
	}
	saved3, err := store.Load()
	if err != nil || saved3.RefreshToken == saved2.RefreshToken {
		t.Fatalf("expected newly rotated refresh token, err=%v", err)
	}

	rawClient := auth.NewAuthClient(apiBaseURL, nil)
	if _, reuseErr := rawClient.Refresh(context.Background(), saved1.RefreshToken); reuseErr == nil {
		t.Fatal("expected old refresh token reuse to be rejected by real backend")
	}

	// Stage 4: Logout revokes remote session in PostgreSQL and deletes stored credential.
	out := binding2.Logout()
	if out.State != auth.StateSignedOut {
		t.Fatalf("expected signed_out after logout, got %+v", out)
	}
	if _, loadErr := store.Load(); !errors.Is(loadErr, auth.ErrCredentialsNotFound) {
		t.Fatalf("expected stored credentials deleted after logout, got %v", loadErr)
	}
	if _, postLogoutErr := rawClient.Refresh(context.Background(), saved3.RefreshToken); postLogoutErr == nil {
		t.Fatal("expected latest refresh token to be rejected after logout revocation")
	}

	// Stage 5: Consent denied leaves desktop signed_out with empty credential store.
	svcDeny, err := auth.NewDesktopAuthService(authCfg, nil, simulateConsent("deny"), store)
	if err != nil {
		t.Fatalf("NewDesktopAuthService deny: %v", err)
	}
	denyBinding := NewDesktopAuthBinding(svcDeny)
	denyStatus := denyBinding.StartLogin()
	if denyStatus.State != auth.StateSignedOut || denyStatus.Error != "access_denied" {
		t.Fatalf("expected signed_out with access_denied, got %+v", denyStatus)
	}
	if _, loadErr := store.Load(); !errors.Is(loadErr, auth.ErrCredentialsNotFound) {
		t.Fatalf("expected empty credential store after deny, got %v", loadErr)
	}
}
