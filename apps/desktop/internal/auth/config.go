package auth

import (
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"
)

const (
	DefaultAuthTimeout = 5 * time.Minute
	DefaultHTTPTimeout = 15 * time.Second
)

// Config configures the native desktop authentication runtime.
// Production mode requires HTTPS URLs. Development mode must be explicitly
// enabled via AllowInsecureLoopbackHTTP to permit http://127.0.0.1 or localhost.
type Config struct {
	ClientID                  string
	APIBaseURL                string
	WebBaseURL                string
	AllowInsecureLoopbackHTTP bool
	AuthTimeout               time.Duration
	HTTPTimeout               time.Duration
}

func (c Config) withDefaults() Config {
	out := c
	if strings.TrimSpace(out.ClientID) == "" {
		out.ClientID = DefaultClientID
	}
	out.APIBaseURL = strings.TrimRight(strings.TrimSpace(out.APIBaseURL), "/")
	out.WebBaseURL = strings.TrimRight(strings.TrimSpace(out.WebBaseURL), "/")
	if out.AuthTimeout <= 0 {
		out.AuthTimeout = DefaultAuthTimeout
	}
	if out.HTTPTimeout <= 0 {
		out.HTTPTimeout = DefaultHTTPTimeout
	}
	return out
}

func (c Config) Validate() error {
	norm := c.withDefaults()
	if err := validateBaseURL("api_base_url", norm.APIBaseURL, norm.AllowInsecureLoopbackHTTP); err != nil {
		return err
	}
	if err := validateBaseURL("web_base_url", norm.WebBaseURL, norm.AllowInsecureLoopbackHTTP); err != nil {
		return err
	}
	if norm.ClientID != DefaultClientID {
		return fmt.Errorf("unsupported client_id %q", norm.ClientID)
	}
	return nil
}

func validateBaseURL(name, raw string, allowLoopbackHTTP bool) error {
	if raw == "" {
		return fmt.Errorf("%s is required", name)
	}
	u, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("invalid %s: %w", name, err)
	}
	if u.User != nil {
		return fmt.Errorf("%s must not contain userinfo", name)
	}
	if u.RawQuery != "" || u.Fragment != "" {
		return fmt.Errorf("%s must not contain query parameters or fragments", name)
	}
	if u.Host == "" {
		return fmt.Errorf("%s must include a host", name)
	}
	switch u.Scheme {
	case "https":
		return nil
	case "http":
		if !allowLoopbackHTTP {
			return fmt.Errorf("%s must use https outside explicit development mode", name)
		}
		host := u.Hostname()
		if host != "127.0.0.1" && host != "localhost" {
			return fmt.Errorf("%s http is allowed only for loopback hosts in development mode", name)
		}
		return nil
	default:
		return errors.New(name + " scheme must be https")
	}
}
