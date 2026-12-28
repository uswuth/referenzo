package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"referenzo/desktop/internal/auth"
)

func TestDesktopAuthBinding_WailsRegistrationAndNonSecretContract(t *testing.T) {
	store := auth.NewMemoryCredentialStore()
	svc, err := auth.NewDesktopAuthService(auth.Config{
		ClientID:                  auth.DefaultClientID,
		APIBaseURL:                "http://127.0.0.1:8080/api/v1",
		WebBaseURL:                "http://127.0.0.1:5173",
		AllowInsecureLoopbackHTTP: true,
	}, nil, nil, store)
	if err != nil {
		t.Fatalf("NewDesktopAuthService: %v", err)
	}
	binding := NewDesktopAuthBinding(svc)

	// Initialize a real Wails v3 App so globalApplication is populated.
	wailsApp := application.New(application.Options{
		Name: "ReferenzoTest",
		Services: []application.Service{
			application.NewService(binding),
		},
	})
	if wailsApp == nil {
		t.Fatal("expected non-nil Wails v3 application")
	}

	bindings := application.NewBindings(nil, nil)
	if err := bindings.Add(application.NewService(binding)); err != nil {
		t.Fatalf("register DesktopAuthBinding in Wails v3 bindings: %v", err)
	}

	pkgPath := reflect.TypeOf(*binding).PkgPath()
	// Under `go test` the package path is the module path ("referenzo/desktop");
	// in the compiled executable (`go build .`) Go reports it as "main".
	if pkgPath != "main" && pkgPath != "referenzo/desktop" {
		t.Fatalf("unexpected Wails binding package path %q", pkgPath)
	}
	wantMethods := []string{
		"GetStatus",
		"RestoreSession",
		"StartLogin",
		"CancelLogin",
		"RefreshSession",
		"Logout",
	}

	for _, name := range wantMethods {
		fqn := pkgPath + ".DesktopAuthBinding." + name
		method := bindings.Get(&application.CallOptions{MethodName: fqn})
		if method == nil {
			t.Fatalf("expected Wails bound method %q to be registered", fqn)
		}
	}

	// Ensure duplicate registration of the same binding service is rejected.
	if err := bindings.Add(application.NewService(binding)); err == nil {
		t.Fatal("expected duplicate DesktopAuthBinding registration to fail")
	}

	// Verify GetStatus through Wails Bindings.Call returns only non-secret fields.
	getStatusMethod := bindings.Get(&application.CallOptions{MethodName: pkgPath + ".DesktopAuthBinding.GetStatus"})
	res, err := getStatusMethod.Call(context.Background(), nil)
	if err != nil {
		t.Fatalf("Call GetStatus failed: %v", err)
	}
	raw, err := json.Marshal(res)
	if err != nil {
		t.Fatalf("marshal GetStatus result: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil {
		t.Fatalf("unmarshal GetStatus JSON: %v", err)
	}
	for _, forbidden := range []string{"access_token", "refresh_token", "code_verifier", "state_token", "verifier", "secret"} {
		if _, exists := payload[forbidden]; exists {
			t.Fatalf("binding payload leaked forbidden field %q: %s", forbidden, string(raw))
		}
	}
	if payload["state"] != auth.StateSignedOut {
		t.Fatalf("expected initial state signed_out, got %v", payload["state"])
	}
}

func TestDesktopAuthBinding_ShutdownCancelsActiveLogin(t *testing.T) {
	browserOpened := make(chan struct{}, 1)
	var redirectURI string
	var mu sync.Mutex

	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/v1/auth/desktop/authorize", func(w http.ResponseWriter, r *http.Request) {
		var req auth.AuthorizeRequest
		_ = json.NewDecoder(r.Body).Decode(&req)
		mu.Lock()
		redirectURI = req.RedirectURI
		mu.Unlock()
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success":    true,
			"request_id": "req-shutdown",
			"data":       map[string]any{"transaction_id": "tx-shutdown", "expires_at": time.Now().UTC().Add(time.Minute)},
		})
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()

	store := auth.NewMemoryCredentialStore()
	svc, err := auth.NewDesktopAuthService(auth.Config{
		ClientID:                  auth.DefaultClientID,
		APIBaseURL:                srv.URL + "/api/v1",
		WebBaseURL:                srv.URL,
		AllowInsecureLoopbackHTTP: true,
		AuthTimeout:               30 * time.Second,
	}, nil, testBrowserOpener{fn: func(_ string) error {
		browserOpened <- struct{}{}
		return nil
	}}, store)
	if err != nil {
		t.Fatalf("NewDesktopAuthService: %v", err)
	}
	binding := NewDesktopAuthBinding(svc)

	statusCh := make(chan auth.AuthStatus, 1)
	go func() {
		statusCh <- binding.StartLogin()
	}()

	select {
	case <-browserOpened:
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for browser opener")
	}

	// Simulate Wails OnShutdown calling CancelLogin().
	binding.CancelLogin()

	select {
	case st := <-statusCh:
		if st.State != auth.StateSignedOut {
			t.Fatalf("expected signed_out after shutdown cancellation, got %+v", st)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("StartLogin did not exit after CancelLogin")
	}

	// Loopback listener must be closed after cancellation.
	mu.Lock()
	cbURL := redirectURI + "?code=late&state=" + url.QueryEscape(strings.Repeat("s", 32))
	mu.Unlock()
	resp, reqErr := (&http.Client{Timeout: time.Second}).Get(cbURL)
	if reqErr == nil {
		_ = resp.Body.Close()
		t.Fatalf("expected loopback listener closed after cancel, got HTTP %d", resp.StatusCode)
	}
}

type testBrowserOpener struct {
	fn func(rawURL string) error
}

func (o testBrowserOpener) Open(rawURL string) error {
	return o.fn(rawURL)
}
