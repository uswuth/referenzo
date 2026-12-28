package desktopauth

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"net/url"
	"strconv"
	"strings"

	"referenzo/backend/internal/modules/sessions"
)

// AllowedDesktopClientIDs defines public desktop clients permitted to start
// authorization transactions.
var allowedDesktopClientIDs = map[string]struct{}{
	sessions.ClientIDDesktop: {},
}

func validateClientID(clientID string) error {
	if _, ok := allowedDesktopClientIDs[clientID]; !ok {
		return fmt.Errorf("unsupported client_id %q", clientID)
	}
	return nil
}

// validateLoopbackRedirectURI enforces RFC 8252 loopback redirect constraints
// structurally (no regex-only validation).
//
// Accepted form: http://127.0.0.1:<1..65535>/oauth/callback
func validateLoopbackRedirectURI(raw string) error {
	if raw == "" || strings.TrimSpace(raw) != raw {
		return errors.New("redirect_uri must not be empty or contain surrounding whitespace")
	}
	u, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("invalid redirect_uri: %w", err)
	}
	if u.Scheme != "http" {
		return errors.New("redirect_uri scheme must be http for loopback callbacks")
	}
	if u.User != nil {
		return errors.New("redirect_uri must not contain userinfo")
	}
	if u.Opaque != "" {
		return errors.New("redirect_uri must not be opaque")
	}
	if u.RawQuery != "" || u.ForceQuery {
		return errors.New("redirect_uri must not contain query parameters")
	}
	if u.Fragment != "" || strings.Contains(raw, "#") {
		return errors.New("redirect_uri must not contain a fragment")
	}
	if u.RawPath != "" || u.Path != CallbackPath {
		return fmt.Errorf("redirect_uri path must be exactly %s", CallbackPath)
	}

	host, portStr, err := net.SplitHostPort(u.Host)
	if err != nil {
		return errors.New("redirect_uri must include an explicit loopback host and port")
	}
	if host != "127.0.0.1" {
		return errors.New("redirect_uri host must be 127.0.0.1")
	}
	port, err := strconv.Atoi(portStr)
	if err != nil || port < 1 || port > 65535 || strconv.Itoa(port) != portStr {
		return errors.New("redirect_uri port must be between 1 and 65535")
	}

	// Ensure canonical form matches exactly (blocks extra slashes, dots, etc.).
	canonical := "http://127.0.0.1:" + portStr + CallbackPath
	if raw != canonical {
		return errors.New("redirect_uri must match canonical loopback callback form")
	}
	return nil
}

func validateState(state string) error {
	if len(state) < 32 || len(state) > 256 {
		return errors.New("state length must be between 32 and 256 characters")
	}
	for i := 0; i < len(state); i++ {
		c := state[i]
		// Printable ASCII excluding whitespace (0x21..0x7E).
		if c < 0x21 || c > 0x7E {
			return errors.New("state contains invalid characters")
		}
	}
	return nil
}

func validatePKCEChallenge(method, challenge string) error {
	if method != PKCEMethodS256 {
		return errors.New("code_challenge_method must be S256")
	}
	// Base64url without padding of a SHA-256 digest is always 43 characters.
	if len(challenge) != 43 {
		return errors.New("code_challenge must be a 43-character unpadded base64url SHA-256 digest")
	}
	if _, err := base64.RawURLEncoding.DecodeString(challenge); err != nil {
		return errors.New("code_challenge must be valid unpadded base64url")
	}
	return nil
}

func validatePKCEVerifier(verifier string) error {
	// RFC 7636 §4.1: 43..128 characters from ALPHA / DIGIT / "-" / "." / "_" / "~".
	if len(verifier) < 43 || len(verifier) > 128 {
		return errors.New("code_verifier length must be between 43 and 128 characters")
	}
	for i := 0; i < len(verifier); i++ {
		c := verifier[i]
		isAlpha := (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')
		isDigit := c >= '0' && c <= '9'
		isUnreserved := c == '-' || c == '.' || c == '_' || c == '~'
		if !isAlpha && !isDigit && !isUnreserved {
			return errors.New("code_verifier contains invalid characters")
		}
	}
	return nil
}

func verifyPKCEChallenge(verifier, expectedChallenge string) bool {
	if err := validatePKCEVerifier(verifier); err != nil {
		return false
	}
	sum := sha256.Sum256([]byte(verifier))
	computed := base64.RawURLEncoding.EncodeToString(sum[:])
	return subtle.ConstantTimeCompare([]byte(computed), []byte(expectedChallenge)) == 1
}

func buildCallbackURL(redirectURI string, params url.Values) string {
	return redirectURI + "?" + params.Encode()
}
