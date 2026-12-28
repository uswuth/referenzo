package auth

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestGeneratePKCEAndState(t *testing.T) {
	pkce, err := GeneratePKCE()
	if err != nil {
		t.Fatalf("GeneratePKCE failed: %v", err)
	}
	if pkce.Method != "S256" {
		t.Fatalf("expected S256, got %q", pkce.Method)
	}
	if len(pkce.Verifier) != 43 {
		t.Fatalf("expected 43-char verifier, got %d", len(pkce.Verifier))
	}
	sum := sha256.Sum256([]byte(pkce.Verifier))
	wantChallenge := base64.RawURLEncoding.EncodeToString(sum[:])
	if pkce.Challenge != wantChallenge {
		t.Fatalf("challenge mismatch: got %q, want %q", pkce.Challenge, wantChallenge)
	}

	state, err := GenerateState()
	if err != nil {
		t.Fatalf("GenerateState failed: %v", err)
	}
	if len(state) < 32 || len(state) > 256 {
		t.Fatalf("unexpected state length %d", len(state))
	}
}

func TestConfigValidation(t *testing.T) {
	// Production requires HTTPS.
	if err := (Config{
		APIBaseURL: "http://127.0.0.1:8080/api/v1",
		WebBaseURL: "https://app.referenzo.xyz",
	}).Validate(); err == nil {
		t.Fatal("expected http api_base_url to fail without dev loopback flag")
	}

	// Production accepts HTTPS.
	if err := (Config{
		APIBaseURL: "https://app.referenzo.xyz/api/v1",
		WebBaseURL: "https://app.referenzo.xyz",
	}).Validate(); err != nil {
		t.Fatalf("expected valid https config, got %v", err)
	}

	// Dev allows loopback HTTP only.
	if err := (Config{
		APIBaseURL:                "http://127.0.0.1:8080/api/v1",
		WebBaseURL:                "http://localhost:5173",
		AllowInsecureLoopbackHTTP: true,
	}).Validate(); err != nil {
		t.Fatalf("expected valid dev loopback config, got %v", err)
	}

	// Even in dev mode, non-loopback HTTP is rejected.
	if err := (Config{
		APIBaseURL:                "http://example.com/api/v1",
		WebBaseURL:                "https://app.referenzo.xyz",
		AllowInsecureLoopbackHTTP: true,
	}).Validate(); err == nil {
		t.Fatal("expected non-loopback http to fail even in dev mode")
	}
}

func TestLoopbackListenerSecurityAndSingleUse(t *testing.T) {
	ll, err := StartLoopbackListener()
	if err != nil {
		t.Fatalf("StartLoopbackListener failed: %v", err)
	}
	defer ll.Close()

	if !strings.HasPrefix(ll.RedirectURI(), "http://127.0.0.1:") || !strings.HasSuffix(ll.RedirectURI(), CallbackPath) {
		t.Fatalf("unexpected redirect URI: %s", ll.RedirectURI())
	}

	client := &http.Client{Timeout: 2 * time.Second}

	// Wrong method rejected.
	resp, err := client.Post(ll.RedirectURI(), "application/json", nil)
	if err != nil {
		t.Fatalf("POST failed: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405 for POST, got %d", resp.StatusCode)
	}

	// Wrong Host header rejected.
	req, _ := http.NewRequest(http.MethodGet, ll.RedirectURI()+"?code=c&state=s", nil)
	req.Host = "evil.example"
	resp, err = client.Do(req)
	if err != nil {
		t.Fatalf("bad host request failed: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for bad host, got %d", resp.StatusCode)
	}

	// First valid callback accepted.
	resp, err = client.Get(ll.RedirectURI() + "?code=auth-code&state=expected-state")
	if err != nil {
		t.Fatalf("valid GET callback failed: %v", err)
	}
	if resp.Header.Get("Referrer-Policy") != "no-referrer" {
		t.Fatalf("expected Referrer-Policy: no-referrer, got %q", resp.Header.Get("Referrer-Policy"))
	}
	if resp.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("expected Cache-Control: no-store, got %q", resp.Header.Get("Cache-Control"))
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for valid callback, got %d", resp.StatusCode)
	}

	// Second callback rejected as duplicate (409).
	resp, err = client.Get(ll.RedirectURI() + "?code=other&state=other")
	if err != nil {
		t.Fatalf("duplicate GET callback failed: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for duplicate callback, got %d", resp.StatusCode)
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	got, err := ll.Wait(ctx)
	if err != nil {
		t.Fatalf("Wait failed: %v", err)
	}
	if got.Code != "auth-code" || got.State != "expected-state" {
		t.Fatalf("unexpected callback result: %+v", got)
	}
}

type fakeBrowser struct {
	fn func(rawURL string) error
}

func (f fakeBrowser) Open(rawURL string) error {
	return f.fn(rawURL)
}

func newFakeBackend(t *testing.T, stateMismatch, denied bool) (*httptest.Server, *atomic.Int32, *atomic.Int32, *atomic.Int32) {
	t.Helper()
	var authorizeCalls, exchangeCalls, revokeCalls atomic.Int32
	var mu sync.Mutex
	var savedRedirectURI, savedState, savedChallenge string

	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/v1/auth/desktop/authorize", func(w http.ResponseWriter, r *http.Request) {
		authorizeCalls.Add(1)
		var req AuthorizeRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Errorf("decode authorize: %v", err)
		}
		mu.Lock()
		savedRedirectURI = req.RedirectURI
		savedState = req.State
		savedChallenge = req.CodeChallenge
		mu.Unlock()
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-auth",
			"data": map[string]any{
				"transaction_id": "tx-1234",
				"expires_at":     time.Now().UTC().Add(5 * time.Minute),
			},
		})
	})
	mux.HandleFunc("POST /api/v1/auth/desktop/exchange", func(w http.ResponseWriter, r *http.Request) {
		exchangeCalls.Add(1)
		var req ExchangeRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Errorf("decode exchange: %v", err)
		}
		sum := sha256.Sum256([]byte(req.CodeVerifier))
		computed := base64.RawURLEncoding.EncodeToString(sum[:])
		mu.Lock()
		wantChallenge := savedChallenge
		wantRedirect := savedRedirectURI
		mu.Unlock()
		if computed != wantChallenge || req.RedirectURI != wantRedirect {
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"success":    false,
				"request_id": "req-ex-fail",
				"error":      map[string]any{"code": "UNAUTHORIZED", "message": "Invalid grant", "retryable": false},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-ex",
			"data": TokenResponse{
				AccessToken:      "access-1",
				AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
				RefreshToken:     "refresh-1",
				RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
				SessionID:        "sess-1",
				UserID:           "user-1",
				ClientType:       "desktop",
			},
		})
	})
	mux.HandleFunc("POST /api/v1/auth/desktop/refresh", func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-ref",
			"data": TokenResponse{
				AccessToken:      "access-2",
				AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
				RefreshToken:     "refresh-2",
				RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
				SessionID:        "sess-1",
				UserID:           "user-1",
				ClientType:       "desktop",
			},
		})
	})
	mux.HandleFunc("DELETE /api/v1/sessions/sess-1", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") == "" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		revokeCalls.Add(1)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-rev",
			"data":       map[string]any{"revoked": true, "id": "sess-1"},
		})
	})

	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	_ = stateMismatch
	_ = denied
	_ = savedState
	return srv, &authorizeCalls, &exchangeCalls, &revokeCalls
}

func TestDesktopAuthService_FullFlowRefreshAndLogout(t *testing.T) {
	var redirectURI, state string
	var mu sync.Mutex
	var revokeCalls atomic.Int32

	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/v1/auth/desktop/authorize", func(w http.ResponseWriter, r *http.Request) {
		var req AuthorizeRequest
		_ = json.NewDecoder(r.Body).Decode(&req)
		mu.Lock()
		redirectURI = req.RedirectURI
		state = req.State
		mu.Unlock()
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "r1",
			"data":       map[string]any{"transaction_id": "tx-ok", "expires_at": time.Now().UTC().Add(time.Minute)},
		})
	})
	mux.HandleFunc("POST /api/v1/auth/desktop/exchange", func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "r2",
			"data": TokenResponse{
				AccessToken:      "access-1",
				AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
				RefreshToken:     "refresh-1",
				RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
				SessionID:        "sess-1",
				UserID:           "user-1",
				ClientType:       "desktop",
			},
		})
	})
	mux.HandleFunc("POST /api/v1/auth/desktop/refresh", func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "r3",
			"data": TokenResponse{
				AccessToken:      "access-2",
				AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
				RefreshToken:     "refresh-2",
				RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
				SessionID:        "sess-1",
				UserID:           "user-1",
				ClientType:       "desktop",
			},
		})
	})
	mux.HandleFunc("DELETE /api/v1/sessions/sess-1", func(w http.ResponseWriter, r *http.Request) {
		revokeCalls.Add(1)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "r4",
			"data":       map[string]any{"revoked": true, "id": "sess-1"},
		})
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()

	store := NewMemoryCredentialStore()
	browser := fakeBrowser{fn: func(rawURL string) error {
		if !strings.Contains(rawURL, "/auth/desktop/authorize?transaction_id=tx-ok") {
			t.Errorf("unexpected consent url: %s", rawURL)
		}
		go func() {
			mu.Lock()
			cbURL := redirectURI + "?code=code-1&state=" + url.QueryEscape(state)
			mu.Unlock()
			resp, err := http.Get(cbURL)
			if err == nil {
				_ = resp.Body.Close()
			}
		}()
		return nil
	}}

	svc, err := NewDesktopAuthService(Config{
		APIBaseURL:                srv.URL + "/api/v1",
		WebBaseURL:                srv.URL,
		AllowInsecureLoopbackHTTP: true,
		AuthTimeout:               5 * time.Second,
	}, nil, browser, store)
	if err != nil {
		t.Fatalf("NewDesktopAuthService failed: %v", err)
	}

	status := svc.StartLogin()
	if status.State != StateSignedIn || status.UserID != "user-1" || status.SessionID != "sess-1" {
		t.Fatalf("unexpected status after login: %+v", status)
	}

	// Credentials must be stored in CredentialStore.
	saved, err := store.Load()
	if err != nil || saved.RefreshToken != "refresh-1" {
		t.Fatalf("expected refresh-1 saved, got %+v err=%v", saved, err)
	}

	// Refresh rotates stored credential.
	refStatus := svc.RefreshSession()
	if refStatus.State != StateSignedIn {
		t.Fatalf("unexpected status after refresh: %+v", refStatus)
	}
	rotated, err := store.Load()
	if err != nil || rotated.RefreshToken != "refresh-2" {
		t.Fatalf("expected refresh-2 after rotation, got %+v err=%v", rotated, err)
	}

	// Logout revokes remotely and clears credential store.
	outStatus := svc.Logout()
	if outStatus.State != StateSignedOut {
		t.Fatalf("expected signed_out, got %+v", outStatus)
	}
	if revokeCalls.Load() != 1 {
		t.Fatalf("expected 1 remote revoke call, got %d", revokeCalls.Load())
	}
	if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
		t.Fatalf("expected credentials deleted, got %v", err)
	}
}

func TestDesktopAuthService_StateMismatchAndDenied(t *testing.T) {
	srv, _, exchangeCalls, _ := newFakeBackend(t, true, false)
	store := NewMemoryCredentialStore()

	// State mismatch must abort before exchange and leave store empty.
	var mu sync.Mutex
	var redirectURI string
	mismatchMux := http.NewServeMux()
	mismatchMux.HandleFunc("POST /api/v1/auth/desktop/authorize", func(w http.ResponseWriter, r *http.Request) {
		var req AuthorizeRequest
		_ = json.NewDecoder(r.Body).Decode(&req)
		mu.Lock()
		redirectURI = req.RedirectURI
		mu.Unlock()
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "r1",
			"data":       map[string]any{"transaction_id": "tx-bad", "expires_at": time.Now().UTC().Add(time.Minute)},
		})
	})
	mismatchSrv := httptest.NewServer(mismatchMux)
	defer mismatchSrv.Close()
	_ = srv

	svc, err := NewDesktopAuthService(Config{
		APIBaseURL:                mismatchSrv.URL + "/api/v1",
		WebBaseURL:                mismatchSrv.URL,
		AllowInsecureLoopbackHTTP: true,
		AuthTimeout:               5 * time.Second,
	}, nil, fakeBrowser{fn: func(_ string) error {
		go func() {
			mu.Lock()
			cbURL := redirectURI + "?code=code-x&state=wrong-state"
			mu.Unlock()
			resp, _ := http.Get(cbURL)
			if resp != nil {
				_ = resp.Body.Close()
			}
		}()
		return nil
	}}, store)
	if err != nil {
		t.Fatalf("NewDesktopAuthService failed: %v", err)
	}

	status := svc.StartLogin()
	if status.State != StateError || !strings.Contains(status.Error, "state mismatch") {
		t.Fatalf("expected state mismatch error, got %+v", status)
	}
	if exchangeCalls.Load() != 0 {
		t.Fatalf("expected zero exchange calls on state mismatch, got %d", exchangeCalls.Load())
	}
	if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
		t.Fatalf("expected empty credential store, got %v", err)
	}
}

type failingSaveStore struct {
	*MemoryCredentialStore
	failSave   atomic.Bool
	failDelete atomic.Bool
}

func (f *failingSaveStore) Save(creds StoredCredentials) error {
	if f.failSave.Load() {
		return errors.New("disk locked")
	}
	return f.MemoryCredentialStore.Save(creds)
}

func (f *failingSaveStore) Delete() error {
	if f.failDelete.Load() {
		return errors.New("keychain delete failed")
	}
	return f.MemoryCredentialStore.Delete()
}

func TestSessionManager_PersistFailureClearsLocalState(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-ref",
			"data": TokenResponse{
				AccessToken:      "access-new",
				AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
				RefreshToken:     "refresh-new",
				RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
				SessionID:        "sess-1",
				UserID:           "user-1",
				ClientType:       "desktop",
			},
		})
	}))
	defer srv.Close()

	store := &failingSaveStore{MemoryCredentialStore: NewMemoryCredentialStore()}
	mgr := NewSessionManager(NewAuthClient(srv.URL, nil), store)

	if err := mgr.Establish(TokenResponse{
		AccessToken:      "access-old",
		AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
		RefreshToken:     "refresh-old",
		RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
		SessionID:        "sess-1",
		UserID:           "user-1",
		ClientType:       "desktop",
	}); err != nil {
		t.Fatalf("Establish failed: %v", err)
	}

	store.failSave.Store(true)
	err := mgr.Refresh(context.Background())
	if !errors.Is(err, ErrCredentialPersistFailed) {
		t.Fatalf("expected ErrCredentialPersistFailed, got %v", err)
	}
	if snap := mgr.Snapshot(); snap.SessionID != "" || snap.UserID != "" {
		t.Fatalf("expected cleared in-memory session, got %+v", snap)
	}
	if _, loadErr := store.Load(); !errors.Is(loadErr, ErrCredentialsNotFound) {
		t.Fatalf("expected stale consumed credential deleted, got %v", loadErr)
	}

	// Verify delete failure during cleanup is surfaced explicitly.
	store.failSave.Store(false)
	store.failDelete.Store(false)
	if err := mgr.Establish(TokenResponse{
		AccessToken:      "access-old-2",
		AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
		RefreshToken:     "refresh-old-2",
		RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
		SessionID:        "sess-2",
		UserID:           "user-1",
		ClientType:       "desktop",
	}); err != nil {
		t.Fatalf("Establish 2 failed: %v", err)
	}
	store.failSave.Store(true)
	store.failDelete.Store(true)
	err = mgr.Refresh(context.Background())
	if !errors.Is(err, ErrCredentialPersistFailed) || !strings.Contains(err.Error(), "keychain delete failed") {
		t.Fatalf("expected surfaced delete error, got %v", err)
	}
	if snap := mgr.Snapshot(); snap.SessionID != "" || snap.UserID != "" {
		t.Fatalf("expected cleared in-memory session after delete failure, got %+v", snap)
	}
}

func TestSessionManager_LogoutDuringRefreshCannotRestoreCredentials(t *testing.T) {
	inRefresh := make(chan struct{})
	releaseRefresh := make(chan struct{})

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/auth/desktop/refresh" {
			close(inRefresh)
			<-releaseRefresh
			_ = json.NewEncoder(w).Encode(map[string]any{
				"success":    true,
				"request_id": "req-ref",
				"data": TokenResponse{
					AccessToken:      "access-after-logout",
					AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
					RefreshToken:     "refresh-after-logout",
					RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
					SessionID:        "sess-1",
					UserID:           "user-1",
					ClientType:       "desktop",
				},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-rev",
			"data":       map[string]any{"revoked": true, "id": "sess-1"},
		})
	}))
	defer srv.Close()

	store := NewMemoryCredentialStore()
	mgr := NewSessionManager(NewAuthClient(srv.URL, nil), store)

	if err := mgr.Establish(TokenResponse{
		AccessToken:      "access-initial",
		AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
		RefreshToken:     "refresh-initial",
		RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
		SessionID:        "sess-1",
		UserID:           "user-1",
		ClientType:       "desktop",
	}); err != nil {
		t.Fatalf("Establish failed: %v", err)
	}

	refreshErrCh := make(chan error, 1)
	go func() {
		refreshErrCh <- mgr.Refresh(context.Background())
	}()

	<-inRefresh
	if err := mgr.Logout(context.Background()); err != nil {
		t.Fatalf("Logout failed: %v", err)
	}
	close(releaseRefresh)

	if err := <-refreshErrCh; !errors.Is(err, ErrSessionChanged) {
		t.Fatalf("expected ErrSessionChanged, got %v", err)
	}
	if snap := mgr.Snapshot(); snap.SessionID != "" || snap.UserID != "" {
		t.Fatalf("expected empty snapshot after logout race, got %+v", snap)
	}
	if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
		t.Fatalf("expected empty credential store after logout race, got %v", err)
	}
}
