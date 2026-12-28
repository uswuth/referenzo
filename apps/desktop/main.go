package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"referenzo/backend/pkg/server"
	"referenzo/desktop/internal/auth"
)

const desktopBridgeScriptPath = "/desktop-bridge.js"

const desktopBridgeScriptTag = `<script src="/desktop-bridge.js"></script>`

const desktopBridgeBootstrapJS = `(function () {
  var rt = import('/wails/runtime.js');
  function call(fqn) {
    return rt.then(function (m) { return m.Call.ByName(fqn); });
  }
  window.__referenzoDesktop = {
    GetAppInfo: function () { return call('main.AppService.GetAppInfo'); },
    auth: {
      GetStatus: function () { return call('main.DesktopAuthBinding.GetStatus'); },
      RestoreSession: function () { return call('main.DesktopAuthBinding.RestoreSession'); },
      StartLogin: function () { return call('main.DesktopAuthBinding.StartLogin'); },
      CancelLogin: function () { return call('main.DesktopAuthBinding.CancelLogin'); },
      RefreshSession: function () { return call('main.DesktopAuthBinding.RefreshSession'); },
      Logout: function () { return call('main.DesktopAuthBinding.Logout'); }
    }
  };
})();
`

func desktopAssetHandler(distDir string) http.Handler {
	fsHandler := application.AssetFileServerFS(os.DirFS(distDir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == desktopBridgeScriptPath {
			w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			_, _ = w.Write([]byte(desktopBridgeBootstrapJS))
			return
		}
		if r.URL.Path == "/" || r.URL.Path == "/index.html" {
			raw, err := os.ReadFile(filepath.Join(distDir, "index.html"))
			if err == nil {
				html := string(raw)
				if strings.Contains(html, "<head>") {
					html = strings.Replace(html, "<head>", "<head>\n    "+desktopBridgeScriptTag, 1)
				} else {
					html = desktopBridgeScriptTag + "\n" + html
				}
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				w.Header().Set("Cache-Control", "no-store")
				_, _ = w.Write([]byte(html))
				return
			}
		}
		fsHandler.ServeHTTP(w, r)
	})
}

func main() {
	cfg := server.LoadConfig()

	backend, err := server.New(cfg)
	if err != nil {
		slog.Error("failed to initialize embedded backend", "error", err)
		os.Exit(1)
	}

	go func() {
		if serveErr := backend.Start(); serveErr != nil {
			backend.LogError("embedded backend exited", serveErr)
		}
	}()

	desktopService := NewAppService(cfg)

	apiBaseURL := os.Getenv("REFERENZO_API_BASE_URL")
	if apiBaseURL == "" {
		apiBaseURL = "http://" + cfg.Address() + "/api/v1"
	}
	webBaseURL := os.Getenv("REFERENZO_WEB_BASE_URL")
	if webBaseURL == "" {
		webBaseURL = "http://localhost:5173"
	}
	allowLoopbackHTTP := os.Getenv("REFERENZO_DEV_LOOPBACK_HTTP") != "false" && cfg.Env == "development"

	authService, err := auth.NewDesktopAuthService(auth.Config{
		ClientID:                  auth.DefaultClientID,
		APIBaseURL:                apiBaseURL,
		WebBaseURL:                webBaseURL,
		AllowInsecureLoopbackHTTP: allowLoopbackHTTP,
	}, nil, nil, nil)
	if err != nil {
		slog.Error("failed to initialize desktop auth service", "error", err)
		os.Exit(1)
	}
	authBinding := NewDesktopAuthBinding(authService)

	wailsApp := application.New(application.Options{
		Name:        "Referenzo",
		Description: "Referenzo Desktop Development Shell",
		Services: []application.Service{
			application.NewService(desktopService),
			application.NewService(authBinding),
		},
		Assets: application.AssetOptions{
			Handler: desktopAssetHandler("../frontend/dist"),
		},
		OnShutdown: func() {
			authService.CancelLogin()
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if shutdownErr := backend.Shutdown(ctx); shutdownErr != nil {
				backend.LogError("failed to shutdown embedded backend", shutdownErr)
			}
		},
	})

	wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:  "Referenzo — Dev Validation Console",
		Width:  1280,
		Height: 800,
		URL:    "/",
	})

	if err := wailsApp.Run(); err != nil {
		slog.Error("wails application exited with error", "error", err)
		os.Exit(1)
	}
}
