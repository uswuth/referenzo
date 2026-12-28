package auth

import (
	"context"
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

func TestAuthClient_RejectsRedirectsAndDoesNotForwardBearerHeader(t *testing.T) {
	var targetHit atomic.Bool
	var leakedAuth atomic.Value
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		targetHit.Store(true)
		leakedAuth.Store(r.Header.Get("Authorization"))
		w.WriteHeader(http.StatusOK)
	}))
	defer target.Close()

	redirector := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, target.URL+"/steal", http.StatusTemporaryRedirect)
	}))
	defer redirector.Close()

	client := NewAuthClient(redirector.URL, nil)
	err := client.RevokeSession(context.Background(), "secret-access-token", "sess-1")
	if err == nil {
		t.Fatal("expected redirect response to be rejected as error")
	}
	var apiErr *APIError
	if !errors.As(err, &apiErr) || apiErr.Status != http.StatusTemporaryRedirect {
		t.Fatalf("expected HTTP 307 APIError, got %v", err)
	}
	if targetHit.Load() {
		t.Fatal("AuthClient followed redirect to unexpected host")
	}
	if got, _ := leakedAuth.Load().(string); got != "" {
		t.Fatalf("Authorization header leaked across redirect: %q", got)
	}
}

func TestLoopbackListener_MalformedCallbacksDoNotConsumeSlot(t *testing.T) {
	ll, err := StartLoopbackListener()
	if err != nil {
		t.Fatalf("StartLoopbackListener: %v", err)
	}
	defer ll.Close()

	client := &http.Client{Timeout: 2 * time.Second}

	badCases := []struct {
		name   string
		url    string
		status int
	}{
		{"wrong path", strings.TrimSuffix(ll.RedirectURI(), CallbackPath) + "/other?code=c&state=s", http.StatusNotFound},
		{"missing state", ll.RedirectURI() + "?code=c", http.StatusBadRequest},
		{"missing code and error", ll.RedirectURI() + "?state=s", http.StatusBadRequest},
		{"empty query", ll.RedirectURI(), http.StatusBadRequest},
		{"malformed query", ll.RedirectURI() + "?code=%ZZ&state=s", http.StatusBadRequest},
		{"both code and error", ll.RedirectURI() + "?code=c&error=access_denied&state=s", http.StatusBadRequest},
	}

	for _, tc := range badCases {
		resp, reqErr := client.Get(tc.url)
		if reqErr != nil {
			t.Fatalf("%s request failed: %v", tc.name, reqErr)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != tc.status {
			t.Fatalf("%s: expected HTTP %d, got %d", tc.name, tc.status, resp.StatusCode)
		}
	}

	// Legitimate callback must still succeed after malformed probes.
	resp, err := client.Get(ll.RedirectURI() + "?code=real-code&state=real-state")
	if err != nil {
		t.Fatalf("legitimate callback failed: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for legitimate callback, got %d", resp.StatusCode)
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	got, err := ll.Wait(ctx)
	if err != nil {
		t.Fatalf("Wait failed: %v", err)
	}
	if got.Code != "real-code" || got.State != "real-state" {
		t.Fatalf("unexpected callback result: %+v", got)
	}
}

func TestDesktopAuthService_OAuthErrorResponseAndLifecycleFailures(t *testing.T) {
	t.Run("oauth access_denied error passes state validation and leaves signed_out", func(t *testing.T) {
		var mu sync.Mutex
		var redirectURI, state string
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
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
				"data":       map[string]any{"transaction_id": "tx-deny", "expires_at": time.Now().UTC().Add(time.Minute)},
			})
		}))
		defer srv.Close()

		store := NewMemoryCredentialStore()
		svc, err := NewDesktopAuthService(Config{
			APIBaseURL:                srv.URL + "/api/v1",
			WebBaseURL:                srv.URL,
			AllowInsecureLoopbackHTTP: true,
			AuthTimeout:               5 * time.Second,
		}, nil, fakeBrowser{fn: func(_ string) error {
			go func() {
				mu.Lock()
				cbURL := redirectURI + "?error=access_denied&state=" + url.QueryEscape(state)
				mu.Unlock()
				resp, _ := http.Get(cbURL)
				if resp != nil {
					_ = resp.Body.Close()
				}
			}()
			return nil
		}}, store)
		if err != nil {
			t.Fatalf("NewDesktopAuthService: %v", err)
		}

		st := svc.StartLogin()
		if st.State != StateSignedOut || st.Error != "access_denied" {
			t.Fatalf("expected signed_out with access_denied, got %+v", st)
		}
		if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
			t.Fatalf("expected empty store, got %v", err)
		}
	})

	t.Run("browser opener failure leaves state error and closes listener", func(t *testing.T) {
		var redirectURI string
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var req AuthorizeRequest
			_ = json.NewDecoder(r.Body).Decode(&req)
			redirectURI = req.RedirectURI
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"success":    true,
				"request_id": "r2",
				"data":       map[string]any{"transaction_id": "tx-b", "expires_at": time.Now().UTC().Add(time.Minute)},
			})
		}))
		defer srv.Close()

		svc, err := NewDesktopAuthService(Config{
			APIBaseURL:                srv.URL + "/api/v1",
			WebBaseURL:                srv.URL,
			AllowInsecureLoopbackHTTP: true,
		}, nil, fakeBrowser{fn: func(_ string) error {
			return errors.New("browser unavailable")
		}}, NewMemoryCredentialStore())
		if err != nil {
			t.Fatalf("NewDesktopAuthService: %v", err)
		}

		st := svc.StartLogin()
		if st.State != StateError || !strings.Contains(st.Error, "open browser failed") {
			t.Fatalf("expected browser open error, got %+v", st)
		}
		resp, reqErr := (&http.Client{Timeout: time.Second}).Get(redirectURI + "?code=c&state=s")
		if reqErr == nil {
			_ = resp.Body.Close()
			t.Fatalf("expected listener closed after browser failure, got HTTP %d", resp.StatusCode)
		}
	})

	t.Run("invalid exchange response with wrong client_type fails safely", func(t *testing.T) {
		var mu sync.Mutex
		var redirectURI, state string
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
				"request_id": "r3",
				"data":       map[string]any{"transaction_id": "tx-badtype", "expires_at": time.Now().UTC().Add(time.Minute)},
			})
		})
		mux.HandleFunc("POST /api/v1/auth/desktop/exchange", func(w http.ResponseWriter, r *http.Request) {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"success":    true,
				"request_id": "r4",
				"data": TokenResponse{
					AccessToken:      "a",
					AccessExpiresAt:  time.Now().UTC().Add(time.Minute),
					RefreshToken:     "r",
					RefreshExpiresAt: time.Now().UTC().Add(time.Hour),
					SessionID:        "s1",
					UserID:           "u1",
					ClientType:       "web",
				},
			})
		})
		srv := httptest.NewServer(mux)
		defer srv.Close()

		store := NewMemoryCredentialStore()
		svc, err := NewDesktopAuthService(Config{
			APIBaseURL:                srv.URL + "/api/v1",
			WebBaseURL:                srv.URL,
			AllowInsecureLoopbackHTTP: true,
			AuthTimeout:               5 * time.Second,
		}, nil, fakeBrowser{fn: func(_ string) error {
			go func() {
				mu.Lock()
				cbURL := redirectURI + "?code=c&state=" + url.QueryEscape(state)
				mu.Unlock()
				resp, _ := http.Get(cbURL)
				if resp != nil {
					_ = resp.Body.Close()
				}
			}()
			return nil
		}}, store)
		if err != nil {
			t.Fatalf("NewDesktopAuthService: %v", err)
		}

		st := svc.StartLogin()
		if st.State != StateError || !strings.Contains(st.Error, "client_type") {
			t.Fatalf("expected client_type validation error, got %+v", st)
		}
		if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
			t.Fatalf("expected empty credential store, got %v", err)
		}
	})
}

func TestSessionManager_RestoreRefreshErrorsAndRepeatedLogout(t *testing.T) {
	var refreshCount atomic.Int32
	var returnStatus atomic.Int32
	returnStatus.Store(http.StatusOK)

	mux := http.NewServeMux()
	mux.HandleFunc("POST /auth/desktop/refresh", func(w http.ResponseWriter, r *http.Request) {
		n := refreshCount.Add(1)
		status := int(returnStatus.Load())
		if status != http.StatusOK {
			w.WriteHeader(status)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"success":    false,
				"request_id": "req-err",
				"error":      map[string]any{"code": "ERR", "message": "refresh failed", "retryable": status >= 500},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-ref",
			"data": TokenResponse{
				AccessToken:      "access-" + strings.Repeat("x", int(n)),
				AccessExpiresAt:  time.Now().UTC().Add(15 * time.Minute),
				RefreshToken:     "refresh-" + strings.Repeat("r", int(n)),
				RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
				SessionID:        "sess-1",
				UserID:           "user-1",
				ClientType:       "desktop",
			},
		})
	})
	mux.HandleFunc("DELETE /sessions/sess-1", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    false,
			"request_id": "req-rev-fail",
			"error":      map[string]any{"code": "INTERNAL", "message": "remote down", "retryable": true},
		})
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()

	store := NewMemoryCredentialStore()
	if err := store.Save(StoredCredentials{
		RefreshToken:     "initial-refresh",
		RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
		SessionID:        "sess-1",
		UserID:           "user-1",
	}); err != nil {
		t.Fatalf("Save initial creds: %v", err)
	}

	// Ensure StoredCredentials JSON never includes access_token.
	rawCreds, _ := json.Marshal(StoredCredentials{
		RefreshToken: "r", RefreshExpiresAt: time.Now().UTC(), SessionID: "s", UserID: "u",
	})
	if strings.Contains(string(rawCreds), "access_token") {
		t.Fatalf("StoredCredentials unexpectedly contains access_token: %s", string(rawCreds))
	}

	// Simulated restart: fresh SessionManager restores from CredentialStore.
	mgr := NewSessionManager(NewAuthClient(srv.URL, nil), store)
	snap, err := mgr.Restore(context.Background())
	if err != nil || snap.UserID != "user-1" || snap.SessionID != "sess-1" {
		t.Fatalf("Restore failed: snap=%+v err=%v", snap, err)
	}

	// 500 server error keeps stored credentials intact.
	returnStatus.Store(http.StatusInternalServerError)
	if err := mgr.Refresh(context.Background()); err == nil {
		t.Fatal("expected error on 500 refresh")
	}
	if _, err := store.Load(); err != nil {
		t.Fatalf("expected stored creds preserved on 500, got %v", err)
	}

	// Failed remote revocation on logout still clears local session & store.
	if err := mgr.Logout(context.Background()); err == nil {
		t.Fatal("expected remote revocation error surfaced")
	}
	if snap := mgr.Snapshot(); snap.SessionID != "" || snap.UserID != "" {
		t.Fatalf("expected local state cleared after failed remote revoke, got %+v", snap)
	}
	if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
		t.Fatalf("expected stored creds deleted after failed remote revoke, got %v", err)
	}

	// Repeated logout is safe and idempotent.
	if err := mgr.Logout(context.Background()); err != nil {
		t.Fatalf("expected repeated logout to succeed, got %v", err)
	}

	// 401 unauthorized refresh clears stored credentials.
	_ = store.Save(StoredCredentials{
		RefreshToken:     "revoked-refresh",
		RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour),
		SessionID:        "sess-1",
		UserID:           "user-1",
	})
	returnStatus.Store(http.StatusUnauthorized)
	if err := mgr.Refresh(context.Background()); err == nil {
		t.Fatal("expected error on 401 refresh")
	}
	if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
		t.Fatalf("expected stored creds cleared on 401, got %v", err)
	}
}
