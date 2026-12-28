package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDesktopAssetHandler_InjectsExternalScriptAndPreservesCSP(t *testing.T) {
	distDir := t.TempDir()
	originalHTML := `<!doctype html>
<html lang="en">
  <head>
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';"
    />
    <title>Referenzo</title>
  </head>
  <body><div id="root"></div></body>
</html>`
	if err := os.WriteFile(filepath.Join(distDir, "index.html"), []byte(originalHTML), 0o600); err != nil {
		t.Fatalf("write index.html: %v", err)
	}

	handler := desktopAssetHandler(distDir)

	for _, path := range []string{"/", "/index.html"} {
		t.Run(path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, path, nil)
			handler.ServeHTTP(rec, req)

			if rec.Code != http.StatusOK {
				t.Fatalf("expected 200 for %s, got %d", path, rec.Code)
			}
			if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "text/html") {
				t.Fatalf("expected text/html content type, got %q", ct)
			}
			if cc := rec.Header().Get("Cache-Control"); cc != "no-store" {
				t.Fatalf("expected Cache-Control no-store, got %q", cc)
			}

			body := rec.Body.String()
			if !strings.Contains(body, `<script src="/desktop-bridge.js"></script>`) {
				t.Fatalf("expected external desktop bridge script tag in HTML, got:\n%s", body)
			}
			if strings.Contains(body, "window.__referenzoDesktop") {
				t.Fatalf("expected no inline desktop bridge script in HTML, got:\n%s", body)
			}
			if !strings.Contains(body, `script-src 'self'`) {
				t.Fatalf("expected CSP script-src 'self' to be preserved, got:\n%s", body)
			}
			if strings.Contains(body, "script-src 'self' 'unsafe-inline'") || strings.Contains(body, "unsafe-eval") {
				t.Fatalf("expected CSP not to be weakened, got:\n%s", body)
			}
		})
	}

	// Verify source index.html on disk was never mutated (web/desktop isolation).
	diskBytes, err := os.ReadFile(filepath.Join(distDir, "index.html"))
	if err != nil {
		t.Fatalf("re-read index.html: %v", err)
	}
	if strings.Contains(string(diskBytes), "desktop-bridge.js") || strings.Contains(string(diskBytes), "__referenzoDesktop") {
		t.Fatalf("expected source index.html on disk to remain unmodified")
	}
}

func TestDesktopAssetHandler_ServesDesktopBridgeScript(t *testing.T) {
	distDir := t.TempDir()
	handler := desktopAssetHandler(distDir)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/desktop-bridge.js", nil)
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for /desktop-bridge.js, got %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/javascript; charset=utf-8" {
		t.Fatalf("expected application/javascript; charset=utf-8, got %q", ct)
	}
	if cc := rec.Header().Get("Cache-Control"); cc != "no-store" {
		t.Fatalf("expected Cache-Control no-store, got %q", cc)
	}

	body := rec.Body.String()
	for _, want := range []string{
		"import('/wails/runtime.js')",
		"window.__referenzoDesktop",
		"main.AppService.GetAppInfo",
		"main.DesktopAuthBinding.GetStatus",
		"main.DesktopAuthBinding.RestoreSession",
		"main.DesktopAuthBinding.StartLogin",
		"main.DesktopAuthBinding.CancelLogin",
		"main.DesktopAuthBinding.RefreshSession",
		"main.DesktopAuthBinding.Logout",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("expected /desktop-bridge.js to contain %q, got:\n%s", want, body)
		}
	}
}

func TestDesktopAssetHandler_StaticAssetsAndMissingResources(t *testing.T) {
	distDir := t.TempDir()
	if err := os.WriteFile(filepath.Join(distDir, "index.html"), []byte("<html><head></head><body></body></html>"), 0o600); err != nil {
		t.Fatalf("write index.html: %v", err)
	}
	if err := os.WriteFile(filepath.Join(distDir, "app.js"), []byte("console.log('ok');"), 0o600); err != nil {
		t.Fatalf("write app.js: %v", err)
	}
	handler := desktopAssetHandler(distDir)

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/app.js", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for /app.js, got %d (body: %s)", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "__referenzoDesktop") {
		t.Fatalf("static asset must not contain desktop bridge code")
	}

	missing := httptest.NewRecorder()
	handler.ServeHTTP(missing, httptest.NewRequest(http.MethodGet, "/does-not-exist.js", nil))
	if missing.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for missing resource, got %d (body: %s)", missing.Code, missing.Body.String())
	}

	// Missing index.html in an empty dir falls through cleanly to Wails AssetFileServerFS (500).
	emptyHandler := desktopAssetHandler(t.TempDir())
	missingIndex := httptest.NewRecorder()
	emptyHandler.ServeHTTP(missingIndex, httptest.NewRequest(http.MethodGet, "/index.html", nil))
	if missingIndex.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 from Wails AssetFileServerFS when index.html is missing, got %d (body: %s)", missingIndex.Code, missingIndex.Body.String())
	}
}
