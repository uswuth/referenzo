package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

const maxResponseBytes = 1 << 20 // 1 MiB

// APIError represents a structured error response from the Referenzo backend.
type APIError struct {
	Status    int
	Code      string
	Message   string
	RequestID string
	Retryable bool
}

func (e *APIError) Error() string {
	if e.Code != "" {
		return fmt.Sprintf("%s (%d): %s", e.Code, e.Status, e.Message)
	}
	return fmt.Sprintf("http %d: %s", e.Status, e.Message)
}

type apiSuccessEnvelope[T any] struct {
	Success   bool   `json:"success"`
	Data      T      `json:"data"`
	RequestID string `json:"request_id"`
}

type apiErrorEnvelope struct {
	Success bool `json:"success"`
	Error   struct {
		Code      string `json:"code"`
		Message   string `json:"message"`
		Retryable bool   `json:"retryable"`
	} `json:"error"`
	RequestID string `json:"request_id"`
}

// AuthorizeRequest matches backend desktopauth.AuthorizeRequest.
type AuthorizeRequest struct {
	ClientID            string `json:"client_id"`
	RedirectURI         string `json:"redirect_uri"`
	CodeChallenge       string `json:"code_challenge"`
	CodeChallengeMethod string `json:"code_challenge_method"`
	State               string `json:"state"`
}

// AuthorizeResponse matches backend desktopauth.AuthorizeResponse.
type AuthorizeResponse struct {
	TransactionID string    `json:"transaction_id"`
	ExpiresAt     time.Time `json:"expires_at"`
}

// ExchangeRequest matches backend desktopauth.ExchangeRequest.
type ExchangeRequest struct {
	Code         string `json:"code"`
	CodeVerifier string `json:"code_verifier"`
	ClientID     string `json:"client_id"`
	RedirectURI  string `json:"redirect_uri"`
}

// TokenResponse matches backend desktopauth.DesktopTokenResponse.
// Callers must never expose AccessToken or RefreshToken to the React UI or logs.
type TokenResponse struct {
	AccessToken      string    `json:"access_token"`
	AccessExpiresAt  time.Time `json:"access_expires_at"`
	RefreshToken     string    `json:"refresh_token"`
	RefreshExpiresAt time.Time `json:"refresh_expires_at"`
	SessionID        string    `json:"session_id"`
	UserID           string    `json:"user_id"`
	ClientType       string    `json:"client_type"`
}

type refreshRequest struct {
	RefreshToken string `json:"refresh_token"`
}

type revokeSessionResponse struct {
	Revoked bool   `json:"revoked"`
	ID      string `json:"id"`
}

// AuthClient communicates with the hosted Referenzo backend's desktop auth and
// existing session revocation endpoints.
type AuthClient struct {
	baseURL    string
	httpClient *http.Client
}

func NewAuthClient(baseURL string, httpClient *http.Client) *AuthClient {
	client := &http.Client{
		Timeout: DefaultHTTPTimeout,
		CheckRedirect: noRedirectPolicy,
	}
	if httpClient != nil {
		copied := *httpClient
		if copied.CheckRedirect == nil {
			copied.CheckRedirect = noRedirectPolicy
		}
		client = &copied
	}
	return &AuthClient{
		baseURL:    baseURL,
		httpClient: client,
	}
}

func noRedirectPolicy(_ *http.Request, _ []*http.Request) error {
	return http.ErrUseLastResponse
}

func (c *AuthClient) Authorize(ctx context.Context, req AuthorizeRequest) (AuthorizeResponse, error) {
	var out AuthorizeResponse
	if err := c.doJSON(ctx, http.MethodPost, "/auth/desktop/authorize", "", req, &out); err != nil {
		return AuthorizeResponse{}, err
	}
	if out.TransactionID == "" {
		return AuthorizeResponse{}, errors.New("backend returned empty transaction_id")
	}
	return out, nil
}

func (c *AuthClient) Exchange(ctx context.Context, req ExchangeRequest) (TokenResponse, error) {
	var out TokenResponse
	if err := c.doJSON(ctx, http.MethodPost, "/auth/desktop/exchange", "", req, &out); err != nil {
		return TokenResponse{}, err
	}
	if err := validateTokenResponse(out); err != nil {
		return TokenResponse{}, err
	}
	return out, nil
}

func (c *AuthClient) Refresh(ctx context.Context, refreshToken string) (TokenResponse, error) {
	var out TokenResponse
	if err := c.doJSON(ctx, http.MethodPost, "/auth/desktop/refresh", "", refreshRequest{RefreshToken: refreshToken}, &out); err != nil {
		return TokenResponse{}, err
	}
	if err := validateTokenResponse(out); err != nil {
		return TokenResponse{}, err
	}
	return out, nil
}

// RevokeSession reuses the existing DELETE /api/v1/sessions/:id endpoint with
// Bearer access-token authentication.
func (c *AuthClient) RevokeSession(ctx context.Context, accessToken, sessionID string) error {
	path := "/sessions/" + url.PathEscape(sessionID)
	var out revokeSessionResponse
	return c.doJSON(ctx, http.MethodDelete, path, accessToken, nil, &out)
}

func validateTokenResponse(res TokenResponse) error {
	if res.AccessToken == "" || res.RefreshToken == "" || res.SessionID == "" || res.UserID == "" {
		return errors.New("backend returned incomplete token response")
	}
	if res.ClientType != "desktop" {
		return fmt.Errorf("unexpected client_type %q in desktop token response", res.ClientType)
	}
	return nil
}

func (c *AuthClient) doJSON(ctx context.Context, method, path, bearerToken string, body, out any) error {
	var reqBody io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return fmt.Errorf("marshal request: %w", err)
		}
		reqBody = bytes.NewReader(encoded)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reqBody)
	if err != nil {
		return fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if bearerToken != "" {
		req.Header.Set("Authorization", "Bearer "+bearerToken)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("request failed: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes))
	if err != nil {
		return fmt.Errorf("read response: %w", err)
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		var errEnv apiErrorEnvelope
		if json.Unmarshal(raw, &errEnv) == nil && errEnv.Error.Message != "" {
			return &APIError{
				Status:    resp.StatusCode,
				Code:      errEnv.Error.Code,
				Message:   errEnv.Error.Message,
				RequestID: errEnv.RequestID,
				Retryable: errEnv.Error.Retryable,
			}
		}
		return &APIError{
			Status:  resp.StatusCode,
			Code:    "HTTP_ERROR",
			Message: http.StatusText(resp.StatusCode),
		}
	}

	var env apiSuccessEnvelope[json.RawMessage]
	if err := json.Unmarshal(raw, &env); err != nil {
		return fmt.Errorf("decode response envelope: %w", err)
	}
	if !env.Success {
		return errors.New("backend returned success=false with 2xx status")
	}
	if out != nil && len(env.Data) > 0 {
		if err := json.Unmarshal(env.Data, out); err != nil {
			return fmt.Errorf("decode response payload: %w", err)
		}
	}
	return nil
}
