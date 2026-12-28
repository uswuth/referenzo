package main

import (
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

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
	appName := os.Getenv("APP_NAME")
	if appName == "" {
		appName = "referenzo"
	}
	appVersion := os.Getenv("APP_VERSION")
	if appVersion == "" {
		appVersion = "0.1.0"
	}
	appEnv := strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV")))
	if appEnv == "" {
		appEnv = "development"
	}

	apiBaseURL := strings.TrimSpace(os.Getenv("REFERENZO_API_BASE_URL"))
	if apiBaseURL == "" {
		apiBaseURL = "http://127.0.0.1:8080/api/v1"
	}
	webBaseURL := strings.TrimSpace(os.Getenv("REFERENZO_WEB_BASE_URL"))
	if webBaseURL == "" {
		webBaseURL = "http://localhost:5173"
	}
	allowLoopbackHTTP := os.Getenv("REFERENZO_DEV_LOOPBACK_HTTP") != "false" && appEnv == "development"

	desktopService := NewAppService(appName, appVersion, apiBaseURL)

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
