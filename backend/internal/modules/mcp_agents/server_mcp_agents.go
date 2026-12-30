package mcpagents

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/adaptor"
	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/shared"
)

type mcpAuthContextKey struct{}

// authenticatedAgent carries server-verified identity for a single HTTP request.
// It is derived solely from the validated rfz_mcp_* credential—never from client metadata.
type authenticatedAgent struct {
	AgentID       uuid.UUID
	WorkspaceID   uuid.UUID
	OwnerUserID   uuid.UUID
	Scopes        []string
	CorrelationID string
	RemoteAddr    string
	UserAgent     string
	SecretHash    string
	Transport     AgentTransport
}

func (a *authenticatedAgent) hasScope(scope string) bool {
	for _, s := range a.Scopes {
		if s == scope {
			return true
		}
	}
	return false
}

type activeSessionInfo struct {
	ConnectionID uuid.UUID
	AgentID      uuid.UUID
	WorkspaceID  uuid.UUID
	OwnerUserID  uuid.UUID
}

// SessionActor exposes the server-verified identity of an authenticated MCP session
// to domain tool registrars (keeping mcp_agents free of contextspaces imports).
type SessionActor struct {
	AgentID     uuid.UUID
	WorkspaceID uuid.UUID
	OwnerUserID uuid.UUID
	Scopes      []string
}

// SessionRegistrar registers additional MCP tools or resources on each isolated
// per-session mcp.Server instance.
type SessionRegistrar func(server *mcp.Server, actor SessionActor)

// McpProtocolServer implements Referenzo's authenticated Streamable HTTP MCP server.
// Each authenticated client session receives its own isolated mcp.Server instance.
type McpProtocolServer struct {
	Service         McpAgentServiceInterface    `di.inject:"mcp_agents.service"`
	Repository      McpAgentRepositoryInterface `di.inject:"mcp_agents.repository"`
	Events          EventPublisher              `di.inject:"mcp_agents.events"`
	Logger          *slog.Logger                `di.inject:"platform.logger"`
	StreamKeepAlive time.Duration

	initOnce    sync.Once
	httpHandler http.Handler

	authLimiterMu sync.Mutex
	authBuckets   map[string]*authRateBucket

	registrarsMu sync.RWMutex
	registrars   []SessionRegistrar

	mu       sync.RWMutex
	sessions map[string]activeSessionInfo
}

// AddSessionRegistrar registers a callback invoked for every newly created MCP session.
func (s *McpProtocolServer) AddSessionRegistrar(fn SessionRegistrar) {
	if fn == nil {
		return
	}
	s.registrarsMu.Lock()
	s.registrars = append(s.registrars, fn)
	s.registrarsMu.Unlock()
}

// SanitizeErrorMessage redacts any leaked rfz_mcp_* credentials and truncates error text.
func SanitizeErrorMessage(raw string) string {
	return sanitizeErrorMessage(raw)
}

// ErrPermissionDenied returns a permission-denied error recognized by instrumentMiddleware.
func ErrPermissionDenied(msg string) error {
	return errPermissionDenied(msg)
}

type authRateBucket struct {
	count   int
	resetAt time.Time
}

const (
	defaultSessionTimeout    = 30 * time.Minute
	defaultStreamKeepAlive   = 20 * time.Second
	defaultAuthFailMaxPerMin = 30
	authFailWindow           = time.Minute
	maxAuthFailRateLimitKeys = 4096
	maxMCPStreamingPeekBytes = 2 << 20 // matches Fiber BodyLimit (2 MiB)
	protocolVersionBatchDrop = "2025-06-18"
)

func (s *McpProtocolServer) streamKeepAlive() time.Duration {
	if s.StreamKeepAlive <= 0 {
		return defaultStreamKeepAlive
	}
	return s.StreamKeepAlive
}

var (
	secretPattern   = regexp.MustCompile(`rfz_mcp_[A-Za-z0-9_-]+`)
	maxErrorMsgLen  = 500
	maxIconsJSONLen = 4096
)

func clientIPFromRequest(r *http.Request) string {
	host, _, err := net.SplitHostPort(strings.TrimSpace(r.RemoteAddr))
	if err == nil && host != "" {
		return host
	}
	return strings.TrimSpace(r.RemoteAddr)
}

// allowAuthFailure tracks failed or missing MCP authentication attempts per client IP.
// Valid authenticated requests never call this limiter and are never blocked by it.
func (s *McpProtocolServer) allowAuthFailure(ip string, now time.Time) (allowed bool, retryAfter int) {
	if ip == "" {
		ip = "unknown"
	}
	s.authLimiterMu.Lock()
	defer s.authLimiterMu.Unlock()

	if s.authBuckets == nil {
		s.authBuckets = make(map[string]*authRateBucket)
	}
	if len(s.authBuckets) > maxAuthFailRateLimitKeys/2 {
		for k, b := range s.authBuckets {
			if now.After(b.resetAt) {
				delete(s.authBuckets, k)
			}
		}
		if len(s.authBuckets) > maxAuthFailRateLimitKeys {
			for k := range s.authBuckets {
				delete(s.authBuckets, k)
				if len(s.authBuckets) <= maxAuthFailRateLimitKeys/2 {
					break
				}
			}
		}
	}

	bucket, exists := s.authBuckets[ip]
	if !exists || now.After(bucket.resetAt) {
		s.authBuckets[ip] = &authRateBucket{count: 1, resetAt: now.Add(authFailWindow)}
		return true, 0
	}
	bucket.count++
	if bucket.count > defaultAuthFailMaxPerMin {
		ra := int(math.Ceil(bucket.resetAt.Sub(now).Seconds()))
		if ra < 1 {
			ra = 1
		}
		return false, ra
	}
	return true, 0
}

// sanitizeErrorMessage redacts any leaked credentials and truncates error text.
func sanitizeErrorMessage(raw string) string {
	cleaned := secretPattern.ReplaceAllString(strings.TrimSpace(raw), "rfz_mcp_[REDACTED]")
	if len(cleaned) > maxErrorMsgLen {
		return cleaned[:maxErrorMsgLen] + "..."
	}
	return cleaned
}

func extractMCPCredential(r *http.Request) string {
	auth := strings.TrimSpace(r.Header.Get("Authorization"))
	if len(auth) > 7 && strings.EqualFold(auth[:7], "Bearer ") {
		return strings.TrimSpace(auth[7:])
	}
	return strings.TrimSpace(r.Header.Get("X-MCP-Token"))
}

func writeMCPErrorJSON(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"jsonrpc": "2.0",
		"error": map[string]any{
			"code":    code,
			"message": message,
		},
	})
}

func (s *McpProtocolServer) ensureHandler() http.Handler {
	s.initOnce.Do(func() {
		s.sessions = make(map[string]activeSessionInfo)
		streamHandler := mcp.NewStreamableHTTPHandler(func(r *http.Request) *mcp.Server {
			return s.newSessionServer(r.Context())
		}, &mcp.StreamableHTTPOptions{
			JSONResponse:               true,
			SessionTimeout:             defaultSessionTimeout,
			StreamKeepAlive:            s.streamKeepAlive(),
			Logger:                     s.Logger,
			DisableLocalhostProtection: false,
		})
		s.httpHandler = s.authMiddleware(streamHandler)
	})
	return s.httpHandler
}

// HTTPHandler returns the authenticated Streamable HTTP handler for testing or net/http mounting.
func (s *McpProtocolServer) HTTPHandler() http.Handler {
	return s.ensureHandler()
}

// isStreamingMCPPost reports whether a JSON-RPC POST body represents an actual
// streaming call that go-sdk v1.9.1 serves over SSE even with JSONResponse: true.
//
// Per go-sdk v1.9.1 (streamable.go:1615-1695, server.go:1379):
//   - Only "subscriptions/listen" forces SSE when JSONResponse is enabled.
//   - "subscriptions/listen" requires a non-null JSON-RPC request ID (notifications
//     are rejected and never stream).
//   - JSON-RPC batch arrays are rejected with HTTP 400 when Mcp-Protocol-Version >= 2025-06-18.
func isStreamingMCPPost(body []byte, protocolVersion string) bool {
	trimmed := bytes.TrimSpace(body)
	if len(trimmed) == 0 {
		return false
	}
	type rpcEnvelope struct {
		Method string          `json:"method"`
		ID     json.RawMessage `json:"id"`
	}
	hasValidID := func(raw json.RawMessage) bool {
		id := bytes.TrimSpace(raw)
		return len(id) > 0 && !bytes.Equal(id, []byte("null"))
	}
	if trimmed[0] == '[' {
		if protocolVersion != "" && protocolVersion >= protocolVersionBatchDrop {
			return false
		}
		var batch []rpcEnvelope
		if err := json.Unmarshal(trimmed, &batch); err != nil {
			return false
		}
		for _, item := range batch {
			if item.Method == "subscriptions/listen" && hasValidID(item.ID) {
				return true
			}
		}
		return false
	}
	var single rpcEnvelope
	if err := json.Unmarshal(trimmed, &single); err != nil {
		return false
	}
	return single.Method == "subscriptions/listen" && hasValidID(single.ID)
}

func peekStreamingMCPPost(r *http.Request) bool {
	if r == nil || r.Method != http.MethodPost || r.Body == nil {
		return false
	}
	origBody := r.Body
	prefix, err := io.ReadAll(io.LimitReader(origBody, maxMCPStreamingPeekBytes+1))
	if err != nil {
		r.Body = struct {
			io.Reader
			io.Closer
		}{
			Reader: io.MultiReader(bytes.NewReader(prefix), origBody),
			Closer: origBody,
		}
		return false
	}
	if len(prefix) > maxMCPStreamingPeekBytes {
		r.Body = struct {
			io.Reader
			io.Closer
		}{
			Reader: io.MultiReader(bytes.NewReader(prefix), origBody),
			Closer: origBody,
		}
		return false
	}
	r.Body = io.NopCloser(bytes.NewReader(prefix))
	_ = origBody.Close()
	return isStreamingMCPPost(prefix, strings.TrimSpace(r.Header.Get("Mcp-Protocol-Version")))
}

// FiberHandler mounts the Streamable HTTP MCP handler on Fiber v3, separate from /api/v1 REST routes.
//
// For authenticated streaming POST requests (subscriptions/listen), fasthttp's single
// absolute WriteTimeout is cleared inside authMiddleware strictly AFTER credential
// and session-ownership verification succeed. Standalone GET /mcp and ordinary JSON
// POST requests intentionally retain the server's configured WriteTimeout.
func (s *McpProtocolServer) FiberHandler() fiber.Handler {
	return adaptor.HTTPHandler(s.ensureHandler())
}

func (s *McpProtocolServer) authMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		correlationID := strings.TrimSpace(r.Header.Get("X-Request-ID"))
		if correlationID == "" {
			correlationID = uuid.NewString()
		}
		w.Header().Set("X-Request-ID", correlationID)

		clientIP := clientIPFromRequest(r)
		rawToken := extractMCPCredential(r)
		if rawToken == "" || !strings.HasPrefix(rawToken, "rfz_mcp_") {
			if allowed, retryAfter := s.allowAuthFailure(clientIP, time.Now().UTC()); !allowed {
				w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
				writeMCPErrorJSON(w, http.StatusTooManyRequests, "RATE_LIMITED", "Too many authentication failures; please try again later")
				return
			}
			s.logRejectedAuth(correlationID, clientIP, "missing_credential", "Missing or malformed rfz_mcp_* credential")
			writeMCPErrorJSON(w, http.StatusUnauthorized, "UNAUTHORIZED", "Valid rfz_mcp_* credential required")
			return
		}

		agent, scopes, err := s.Service.AuthenticateSecret(r.Context(), rawToken)
		if err != nil {
			if allowed, retryAfter := s.allowAuthFailure(clientIP, time.Now().UTC()); !allowed {
				w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
				writeMCPErrorJSON(w, http.StatusTooManyRequests, "RATE_LIMITED", "Too many authentication failures; please try again later")
				return
			}
			s.logRejectedAuth(correlationID, clientIP, "invalid_credential", sanitizeErrorMessage(err.Error()))
			writeMCPErrorJSON(w, http.StatusUnauthorized, "UNAUTHORIZED", "Invalid, expired, or revoked MCP agent credential")
			return
		}

		now := time.Now().UTC()
		secretHash := shared.HashToken(rawToken)
		_ = s.Repository.MarkCredentialUsed(r.Context(), secretHash, now)

		authCtx := &authenticatedAgent{
			AgentID:       agent.ID,
			WorkspaceID:   agent.WorkspaceID,
			OwnerUserID:   agent.OwnerUserID,
			Scopes:        scopes,
			CorrelationID: correlationID,
			RemoteAddr:    r.RemoteAddr,
			UserAgent:     r.UserAgent(),
			SecretHash:    secretHash,
			Transport:     TransportHTTPLoopback,
		}

		// Prevent cross-agent or cross-workspace session hijacking when Mcp-Session-Id is supplied.
		if sessionID := strings.TrimSpace(r.Header.Get("Mcp-Session-Id")); sessionID != "" {
			if info, ok := s.lookupSession(r.Context(), sessionID); ok {
				if info.AgentID != authCtx.AgentID || info.WorkspaceID != authCtx.WorkspaceID {
					s.recordRequest(r.Context(), &McpRequestEvent{
						ID:            shared.NewID(),
						RequestID:     uuid.NewString(),
						CorrelationID: correlationID,
						ConnectionID:  &info.ConnectionID,
						SessionID:     sessionID,
						AgentID:       &authCtx.AgentID,
						WorkspaceID:   &authCtx.WorkspaceID,
						OwnerUserID:   &authCtx.OwnerUserID,
						Method:        "session/access",
						Outcome:       OutcomeRejected,
						ErrorCode:     "FORBIDDEN",
						ErrorMessage:  "session does not belong to authenticated agent",
						StartedAt:     now,
						CompletedAt:   &now,
					})
					writeMCPErrorJSON(w, http.StatusForbidden, "FORBIDDEN", "MCP session does not belong to this agent")
					return
				}
			}
			// Handle client-initiated disconnect cleanly after ownership check.
			if r.Method == http.MethodDelete {
				next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), mcpAuthContextKey{}, authCtx)))
				s.handleDisconnect(r.Context(), sessionID, authCtx, ConnectionStatusDisconnected, "")
				return
			}
		}

		// Clear fasthttp's single absolute WriteTimeout strictly AFTER authentication
		// and session-ownership checks succeed, and only for actual streaming POST
		// requests (subscriptions/listen with valid request ID).
		if peekStreamingMCPPost(r) {
			if err := http.NewResponseController(w).SetWriteDeadline(time.Time{}); err != nil {
				if s.Logger != nil {
					s.Logger.Warn("failed to disable write deadline for streaming mcp post", "correlation_id", correlationID, "error", err)
				}
				writeMCPErrorJSON(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Unable to initialize streaming transport")
				return
			}
		}

		ctx := context.WithValue(r.Context(), mcpAuthContextKey{}, authCtx)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (s *McpProtocolServer) newSessionServer(ctx context.Context) *mcp.Server {
	auth, _ := ctx.Value(mcpAuthContextKey{}).(*authenticatedAgent)

	server := mcp.NewServer(&mcp.Implementation{
		Name:    "referenzo",
		Title:   "Referenzo Context Server",
		Version: "0.2.0",
	}, &mcp.ServerOptions{
		Logger: s.Logger,
	})

	server.AddReceivingMiddleware(s.instrumentMiddleware(auth))
	s.registerCoreTools(server, auth)
	if auth != nil {
		sessionActor := SessionActor{
			AgentID:     auth.AgentID,
			WorkspaceID: auth.WorkspaceID,
			OwnerUserID: auth.OwnerUserID,
			Scopes:      append([]string(nil), auth.Scopes...),
		}
		s.registrarsMu.RLock()
		regs := append([]SessionRegistrar(nil), s.registrars...)
		s.registrarsMu.RUnlock()
		for _, reg := range regs {
			reg(server, sessionActor)
		}
	}
	return server
}

type whoamiOutput struct {
	AgentID       string   `json:"agent_id"`
	WorkspaceID   string   `json:"workspace_id"`
	OwnerUserID   string   `json:"owner_user_id"`
	Scopes        []string `json:"scopes"`
	SessionID     string   `json:"session_id"`
	Transport     string   `json:"transport"`
	ClientName    string   `json:"client_declared_name,omitempty"`
	ClientVersion string   `json:"client_declared_version,omitempty"`
	Protocol      string   `json:"protocol_version,omitempty"`
}

func (s *McpProtocolServer) registerCoreTools(server *mcp.Server, auth *authenticatedAgent) {
	type emptyArgs struct{}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_whoami",
		Description: "Return the authenticated Referenzo agent identity, workspace association, and granted scopes.",
	}, func(ctx context.Context, req *mcp.CallToolRequest, _ emptyArgs) (*mcp.CallToolResult, whoamiOutput, error) {
		if auth == nil {
			return nil, whoamiOutput{}, errors.New("unauthenticated MCP request")
		}
		if !auth.hasScope("context:read") {
			return nil, whoamiOutput{}, errPermissionDenied("missing required scope: context:read")
		}
		out := whoamiOutput{
			AgentID:     auth.AgentID.String(),
			WorkspaceID: auth.WorkspaceID.String(),
			OwnerUserID: auth.OwnerUserID.String(),
			Scopes:      append([]string(nil), auth.Scopes...),
			Transport:   string(auth.Transport),
		}
		if req.Session != nil {
			out.SessionID = req.Session.ID()
			if init := req.Session.InitializeParams(); init != nil {
				out.Protocol = init.ProtocolVersion
				if init.ClientInfo != nil {
					out.ClientName = init.ClientInfo.Name
					out.ClientVersion = init.ClientInfo.Version
				}
			}
		}
		body, _ := json.Marshal(out)
		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: string(body)},
			},
		}, out, nil
	})
}

type permissionError struct{ msg string }

func (e permissionError) Error() string { return e.msg }

func errPermissionDenied(msg string) error { return permissionError{msg: msg} }

func (s *McpProtocolServer) instrumentMiddleware(auth *authenticatedAgent) mcp.Middleware {
	return func(next mcp.MethodHandler) mcp.MethodHandler {
		return func(ctx context.Context, method string, req mcp.Request) (mcp.Result, error) {
			started := time.Now().UTC()
			requestID := uuid.NewString()
			toolName := extractToolName(method, req)

			sessionID := ""
			var initParams *mcp.InitializeParams
			if ss, ok := req.GetSession().(*mcp.ServerSession); ok && ss != nil {
				sessionID = ss.ID()
				initParams = ss.InitializeParams()
			}
			if method == "initialize" {
				if p, ok := req.GetParams().(*mcp.InitializeParams); ok && p != nil {
					initParams = p
				}
			}

			var connID *uuid.UUID
			if auth != nil && sessionID != "" {
				if method == "initialize" {
					if info, err := s.ensureConnection(ctx, sessionID, auth, started); err == nil {
						id := info.ConnectionID
						connID = &id
					}
					if initParams != nil {
						s.captureInitialize(ctx, sessionID, connID, auth, initParams, started)
					}
				} else if info, ok := s.lookupSession(ctx, sessionID); ok {
					id := info.ConnectionID
					connID = &id
				} else if method == "tools/call" {
					// Guard against a race where revocation closed/evicted the session
					// between authMiddleware and tool execution.
					return nil, errPermissionDenied("MCP session is closed or revoked")
				}
			}

			// Emit requested lifecycle signal (non-blocking).
			s.publishEvent(AgentEvent{
				Type:          "request." + string(OutcomeRequested),
				Timestamp:     started,
				RequestID:     requestID,
				CorrelationID: authCorrelation(auth),
				ConnectionID:  uuidPtrString(connID),
				SessionID:     sessionID,
				AgentID:       authAgentString(auth),
				WorkspaceID:   authWorkspaceString(auth),
				OwnerUserID:   authOwnerString(auth),
				Method:        method,
				ToolName:      toolName,
				Outcome:       OutcomeRequested,
			})

			ctx, spaceHolder := withVerifiedSpaceHolder(ctx)
			res, err := next(ctx, method, req)
			completed := time.Now().UTC()
			durationMs := completed.Sub(started).Milliseconds()
			verifiedSpaceID := spaceHolder.Get()

			transportOutcome := string(OutcomeSucceeded)
			outcome := OutcomeSucceeded
			errCode := ""
			errMsg := ""
			if err != nil {
				var pErr permissionError
				switch {
				case errors.Is(err, context.Canceled), errors.Is(err, context.DeadlineExceeded):
					transportOutcome = string(OutcomeCancelled)
					outcome = OutcomeCancelled
					errCode = "CANCELLED"
				case errors.As(err, &pErr):
					transportOutcome = string(OutcomeFailed)
					outcome = OutcomeRejected
					errCode = "PERMISSION_DENIED"
				default:
					transportOutcome = string(OutcomeFailed)
					outcome = OutcomeFailed
					errCode = "TOOL_ERROR"
				}
				errMsg = sanitizeErrorMessage(err.Error())
			} else if isToolErr, tOutcome, tCode, tMsg := classifyToolResultError(res); isToolErr {
				// JSON-RPC transport succeeded, but tool execution returned CallToolResult{IsError: true}.
				transportOutcome = string(OutcomeSucceeded)
				outcome = tOutcome
				errCode = tCode
				errMsg = tMsg
			}

			if sessionID != "" {
				if err := s.Repository.TouchConnectionActivity(ctx, sessionID, completed); err != nil && s.Logger != nil {
					s.Logger.Warn("failed to update mcp connection activity", "session_id", sessionID, "error", err)
				}
			}

			evt := &McpRequestEvent{
				ID:               shared.NewID(),
				RequestID:        requestID,
				CorrelationID:    authCorrelation(auth),
				ConnectionID:     connID,
				SessionID:        sessionID,
				Method:           method,
				ToolName:         toolName,
				TransportOutcome: transportOutcome,
				Outcome:          outcome,
				ErrorCode:        errCode,
				ErrorMessage:     errMsg,
				StartedAt:        started,
				CompletedAt:      &completed,
				DurationMs:       durationMs,
			}
			if auth != nil {
				evt.AgentID = &auth.AgentID
				evt.WorkspaceID = &auth.WorkspaceID
				evt.OwnerUserID = &auth.OwnerUserID
				// Only populated when tool/resource authorization + execution succeeded.
				if err == nil && outcome == OutcomeSucceeded && verifiedSpaceID != nil {
					evt.ContextSpaceID = verifiedSpaceID
				}
			}
			s.recordRequest(ctx, evt)

			return res, err
		}
	}
}

func extractToolName(method string, req mcp.Request) string {
	if method != "tools/call" || req == nil {
		return ""
	}
	switch p := req.GetParams().(type) {
	case *mcp.CallToolParamsRaw:
		return p.Name
	case *mcp.CallToolParams:
		return p.Name
	default:
		return ""
	}
}

func (s *McpProtocolServer) ensureConnection(ctx context.Context, sessionID string, auth *authenticatedAgent, now time.Time) (activeSessionInfo, error) {
	s.mu.RLock()
	if info, ok := s.sessions[sessionID]; ok {
		s.mu.RUnlock()
		return info, nil
	}
	s.mu.RUnlock()

	existing, err := s.Repository.FindConnectionBySessionID(ctx, sessionID)
	if err != nil {
		return activeSessionInfo{}, err
	}
	if existing != nil {
		if existing.DisconnectedAt != nil || existing.Status == ConnectionStatusDisconnected {
			return activeSessionInfo{}, errors.New("mcp session has already been disconnected")
		}
		info := activeSessionInfo{
			ConnectionID: existing.ID,
			AgentID:      existing.AgentID,
			WorkspaceID:  existing.WorkspaceID,
			OwnerUserID:  existing.OwnerUserID,
		}
		s.mu.Lock()
		if current, ok := s.sessions[sessionID]; ok {
			s.mu.Unlock()
			return current, nil
		}
		if s.sessions == nil {
			s.sessions = make(map[string]activeSessionInfo)
		}
		s.sessions[sessionID] = info
		s.mu.Unlock()
		return info, nil
	}

	conn := &McpAgentConnection{
		ID:             shared.NewID(),
		SessionID:      sessionID,
		AgentID:        auth.AgentID,
		WorkspaceID:    auth.WorkspaceID,
		OwnerUserID:    auth.OwnerUserID,
		Transport:      auth.Transport,
		Status:         ConnectionStatusConnecting,
		RemoteAddr:     auth.RemoteAddr,
		UserAgent:      auth.UserAgent,
		ConnectedAt:    now,
		LastActivityAt: now,
	}
	if err := s.Repository.CreateConnection(ctx, conn); err != nil {
		return activeSessionInfo{}, err
	}

	info := activeSessionInfo{
		ConnectionID: conn.ID,
		AgentID:      conn.AgentID,
		WorkspaceID:  conn.WorkspaceID,
		OwnerUserID:  conn.OwnerUserID,
	}
	s.mu.Lock()
	if s.sessions == nil {
		s.sessions = make(map[string]activeSessionInfo)
	}
	s.sessions[sessionID] = info
	s.mu.Unlock()

	s.publishEvent(AgentEvent{
		Type:          "connection.established",
		Timestamp:     now,
		CorrelationID: auth.CorrelationID,
		ConnectionID:  conn.ID.String(),
		SessionID:     sessionID,
		AgentID:       auth.AgentID.String(),
		WorkspaceID:   auth.WorkspaceID.String(),
		OwnerUserID:   auth.OwnerUserID.String(),
	})
	return info, nil
}

func (s *McpProtocolServer) captureInitialize(ctx context.Context, sessionID string, connID *uuid.UUID, auth *authenticatedAgent, init *mcp.InitializeParams, now time.Time) {
	update := ConnectionInitUpdate{
		ProtocolVersion: strings.TrimSpace(init.ProtocolVersion),
		InitializedAt:   now,
	}
	if init.ClientInfo != nil {
		update.ClientName = strings.TrimSpace(init.ClientInfo.Name)
		update.ClientVersion = strings.TrimSpace(init.ClientInfo.Version)
		update.ClientTitle = strings.TrimSpace(init.ClientInfo.Title)
		update.ClientDescription = strings.TrimSpace(init.ClientInfo.Description)
		update.ClientWebsiteURL = strings.TrimSpace(init.ClientInfo.WebsiteURL)
		if len(init.ClientInfo.Icons) > 0 {
			if raw, err := json.Marshal(init.ClientInfo.Icons); err == nil && len(raw) <= maxIconsJSONLen {
				update.ClientIconsJSON = string(raw)
			}
		}
	}

	if err := s.Repository.MarkConnectionInitialized(ctx, sessionID, update); err != nil {
		s.Logger.Warn("failed to persist mcp connection initialize metadata", "session_id", sessionID, "error", err)
	}
	if err := s.Repository.UpdateAgentStatus(ctx, auth.AgentID, AgentStatusActive, &now, now); err != nil {
		s.Logger.Warn("failed to update agent active status", "agent_id", auth.AgentID.String(), "error", err)
	}

	evt := &McpRequestEvent{
		ID:            shared.NewID(),
		RequestID:     uuid.NewString(),
		CorrelationID: auth.CorrelationID,
		ConnectionID:  connID,
		SessionID:     sessionID,
		AgentID:       &auth.AgentID,
		WorkspaceID:   &auth.WorkspaceID,
		OwnerUserID:   &auth.OwnerUserID,
		EventType:     "connection.initialized",
		Method:           "initialize",
		TransportOutcome: string(OutcomeSucceeded),
		Outcome:          OutcomeSucceeded,
		StartedAt:     now,
		CompletedAt:   &now,
	}
	s.recordRequest(ctx, evt)

	s.publishEvent(AgentEvent{
		EventID:          evt.ID.String(),
		Type:             "connection.initialized",
		Timestamp:        now,
		CorrelationID:    auth.CorrelationID,
		ConnectionID:     uuidPtrString(connID),
		SessionID:        sessionID,
		AgentID:          auth.AgentID.String(),
		WorkspaceID:      auth.WorkspaceID.String(),
		OwnerUserID:      auth.OwnerUserID.String(),
		TransportOutcome: evt.TransportOutcome,
		ClientName:       update.ClientName,
		ClientVersion:    update.ClientVersion,
	})
}

func (s *McpProtocolServer) handleDisconnect(ctx context.Context, sessionID string, auth *authenticatedAgent, status ConnectionStatus, errMsg string) {
	now := time.Now().UTC()
	var connIDStr string
	s.mu.Lock()
	if info, ok := s.sessions[sessionID]; ok {
		connIDStr = info.ConnectionID.String()
		delete(s.sessions, sessionID)
	}
	s.mu.Unlock()

	if err := s.Repository.CloseConnection(ctx, sessionID, status, sanitizeErrorMessage(errMsg), now); err != nil && s.Logger != nil {
		s.Logger.Warn("failed to close mcp connection", "session_id", sessionID, "status", status, "error", err)
	}
	if _, err := s.Repository.MarkAgentDisconnectedIfIdle(ctx, auth.AgentID, now); err != nil && s.Logger != nil {
		s.Logger.Warn("failed to update idle agent status on disconnect", "agent_id", auth.AgentID.String(), "error", err)
	}

	var connIDPtr *uuid.UUID
	if connIDStr != "" {
		if parsed, err := uuid.Parse(connIDStr); err == nil {
			connIDPtr = &parsed
		}
	}
	evt := &McpRequestEvent{
		ID:            shared.NewID(),
		RequestID:     uuid.NewString(),
		CorrelationID: auth.CorrelationID,
		ConnectionID:  connIDPtr,
		SessionID:     sessionID,
		AgentID:       &auth.AgentID,
		WorkspaceID:   &auth.WorkspaceID,
		OwnerUserID:   &auth.OwnerUserID,
		EventType:     "connection.closed",
		Method:           "session/close",
		TransportOutcome: string(OutcomeSucceeded),
		Outcome:          OutcomeSucceeded,
		ErrorMessage:  sanitizeErrorMessage(errMsg),
		StartedAt:     now,
		CompletedAt:   &now,
	}
	if err := s.Repository.RecordRequestEvent(ctx, evt); err != nil && s.Logger != nil {
		s.Logger.Warn("failed to persist mcp close event", "session_id", sessionID, "error", err)
	}

	s.publishEvent(AgentEvent{
		EventID:          evt.ID.String(),
		Type:             "connection.closed",
		Timestamp:        now,
		CorrelationID:    auth.CorrelationID,
		ConnectionID:     connIDStr,
		SessionID:        sessionID,
		AgentID:          auth.AgentID.String(),
		WorkspaceID:      auth.WorkspaceID.String(),
		OwnerUserID:      auth.OwnerUserID.String(),
		TransportOutcome: evt.TransportOutcome,
		ErrorMessage:     sanitizeErrorMessage(errMsg),
	})
}

// EvictSession removes a session from the in-memory cache only if it matches
// the expected connectionID, preventing a stale reap event from evicting a
// newer valid session that reuses the same sessionID.
func (s *McpProtocolServer) EvictSession(sessionID string, connectionID uuid.UUID) {
	if sessionID == "" {
		return
	}
	s.mu.Lock()
	if info, ok := s.sessions[sessionID]; ok {
		if connectionID == uuid.Nil || info.ConnectionID == connectionID {
			delete(s.sessions, sessionID)
		}
	}
	s.mu.Unlock()
}

func (s *McpProtocolServer) lookupSession(ctx context.Context, sessionID string) (activeSessionInfo, bool) {
	s.mu.RLock()
	if info, ok := s.sessions[sessionID]; ok {
		s.mu.RUnlock()
		return info, true
	}
	s.mu.RUnlock()

	conn, err := s.Repository.FindConnectionBySessionID(ctx, sessionID)
	if err != nil || conn == nil || conn.DisconnectedAt != nil || conn.Status == ConnectionStatusDisconnected {
		return activeSessionInfo{}, false
	}
	info := activeSessionInfo{
		ConnectionID: conn.ID,
		AgentID:      conn.AgentID,
		WorkspaceID:  conn.WorkspaceID,
		OwnerUserID:  conn.OwnerUserID,
	}
	s.mu.Lock()
	if current, ok := s.sessions[sessionID]; ok {
		s.mu.Unlock()
		return current, true
	}
	if s.sessions == nil {
		s.sessions = make(map[string]activeSessionInfo)
	}
	s.sessions[sessionID] = info
	s.mu.Unlock()
	return info, true
}

func eventTypeFromRecord(evt *McpRequestEvent) string {
	if evt.EventType != "" && evt.EventType != "request" {
		return evt.EventType
	}
	return fmt.Sprintf("request.%s", evt.Outcome)
}

func (s *McpProtocolServer) logRejectedAuth(correlationID, clientIP, code, msg string) {
	if s.Logger != nil {
		s.Logger.Warn("mcp authentication rejected",
			"correlation_id", correlationID,
			"client_ip", clientIP,
			"error_code", code,
			"error", sanitizeErrorMessage(msg),
		)
	}
}

func classifyToolResultError(res mcp.Result) (bool, RequestOutcome, string, string) {
	ctr, ok := res.(*mcp.CallToolResult)
	if !ok || ctr == nil || !ctr.IsError {
		return false, OutcomeSucceeded, "", ""
	}
	raw := ""
	for _, item := range ctr.Content {
		if tc, ok := item.(*mcp.TextContent); ok && tc != nil {
			raw = strings.TrimSpace(tc.Text)
			break
		}
	}
	code := "TOOL_ERROR"
	outcome := OutcomeFailed
	for _, candidate := range []string{
		"PERMISSION_DENIED",
		"UNAUTHORIZED",
		"VALIDATION_ERROR",
		"NOT_FOUND",
		"VERSION_CONFLICT",
		"PROPOSAL_EXPIRED",
		"ARCHIVED",
		"CONFLICT",
		"RATE_LIMITED",
		"INTERNAL_ERROR",
	} {
		if strings.HasPrefix(raw, candidate+":") || raw == candidate {
			code = candidate
			if candidate == "PERMISSION_DENIED" || candidate == "UNAUTHORIZED" {
				outcome = OutcomeRejected
			}
			break
		}
	}
	return true, outcome, code, sanitizeErrorMessage(raw)
}

func (s *McpProtocolServer) recordRequest(ctx context.Context, evt *McpRequestEvent) {
	if err := s.Repository.RecordRequestEvent(ctx, evt); err != nil && s.Logger != nil {
		s.Logger.Warn("failed to persist mcp request event", "method", evt.Method, "error", err)
	}
	s.publishEvent(AgentEvent{
		EventID:       evt.ID.String(),
		Type:          eventTypeFromRecord(evt),
		Timestamp:     evt.StartedAt,
		RequestID:     evt.RequestID,
		CorrelationID: evt.CorrelationID,
		ConnectionID:  uuidPtrString(evt.ConnectionID),
		SessionID:     evt.SessionID,
		AgentID:       uuidPtrString(evt.AgentID),
		WorkspaceID:   uuidPtrString(evt.WorkspaceID),
		OwnerUserID:    uuidPtrString(evt.OwnerUserID),
		ContextSpaceID: uuidPtrString(evt.ContextSpaceID),
		ProjectID:      uuidPtrString(evt.ProjectID),
		Method:        evt.Method,
		ToolName:         evt.ToolName,
		TransportOutcome: evt.TransportOutcome,
		Outcome:          evt.Outcome,
		DurationMs:    evt.DurationMs,
		ErrorCode:     evt.ErrorCode,
		ErrorMessage:  evt.ErrorMessage,
	})
}

func (s *McpProtocolServer) publishEvent(evt AgentEvent) {
	if s.Events != nil {
		s.Events.Publish(evt)
	}
}

func authCorrelation(auth *authenticatedAgent) string {
	if auth == nil {
		return ""
	}
	return auth.CorrelationID
}

func authAgentString(auth *authenticatedAgent) string {
	if auth == nil {
		return ""
	}
	return auth.AgentID.String()
}

func authWorkspaceString(auth *authenticatedAgent) string {
	if auth == nil {
		return ""
	}
	return auth.WorkspaceID.String()
}

func authOwnerString(auth *authenticatedAgent) string {
	if auth == nil {
		return ""
	}
	return auth.OwnerUserID.String()
}

func uuidPtrString(id *uuid.UUID) string {
	if id == nil {
		return ""
	}
	return id.String()
}
