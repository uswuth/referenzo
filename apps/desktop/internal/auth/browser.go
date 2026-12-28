package auth

import (
	"fmt"
	"net/url"
	"os/exec"
	"runtime"
)

// BrowserOpener opens an authorization URL in the user's system default browser.
type BrowserOpener interface {
	Open(rawURL string) error
}

// OSBrowserOpener launches the OS default browser without shell interpolation.
type OSBrowserOpener struct {
	AllowInsecureLoopbackHTTP bool
}

func (o OSBrowserOpener) Open(rawURL string) error {
	u, err := url.Parse(rawURL)
	if err != nil {
		return fmt.Errorf("invalid browser url: %w", err)
	}
	if u.Scheme != "https" {
		if !(o.AllowInsecureLoopbackHTTP && u.Scheme == "http" && (u.Hostname() == "127.0.0.1" || u.Hostname() == "localhost")) {
			return fmt.Errorf("refusing to open non-https url scheme %q", u.Scheme)
		}
	}

	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", rawURL)
	case "darwin":
		cmd = exec.Command("open", rawURL)
	default:
		cmd = exec.Command("xdg-open", rawURL)
	}
	return cmd.Start()
}
