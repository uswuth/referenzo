package mcpagents

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

const (
	DefaultActivityPageSize = 50
	MaxActivityPageSize     = 100
	MaxReplayEvents         = 100
)

type AgentConnectionDTO struct {
	ID                string           `json:"id"`
	SessionID         string           `json:"session_id"`
	AgentID           string           `json:"agent_id"`
	WorkspaceID       string           `json:"workspace_id"`
	OwnerUserID       string           `json:"owner_user_id"`
	ContextSpaceID    string           `json:"context_space_id,omitempty"`
	ProjectID         string           `json:"project_id,omitempty"`
	Transport         AgentTransport   `json:"transport"`
	Status            ConnectionStatus `json:"status"`
	ClientName        string           `json:"client_name,omitempty"`
	ClientVersion     string           `json:"client_version,omitempty"`
	ClientTitle       string           `json:"client_title,omitempty"`
	ClientDescription string           `json:"client_description,omitempty"`
	ClientWebsiteURL  string           `json:"client_website_url,omitempty"`
	ProtocolVersion   string           `json:"protocol_version,omitempty"`
	RemoteAddr        string           `json:"remote_addr,omitempty"`
	UserAgent         string           `json:"user_agent,omitempty"`
	DisconnectReason  string           `json:"disconnect_reason,omitempty"`
	ErrorMessage      string           `json:"error_message,omitempty"`
	ConnectedAt       time.Time        `json:"connected_at"`
	InitializedAt     *time.Time       `json:"initialized_at,omitempty"`
	LastActivityAt    time.Time        `json:"last_activity_at"`
	DisconnectedAt    *time.Time       `json:"disconnected_at,omitempty"`
}

type ActivityEventDTO struct {
	ID            string         `json:"id"`
	RequestID     string         `json:"request_id"`
	CorrelationID string         `json:"correlation_id"`
	ConnectionID  string         `json:"connection_id,omitempty"`
	SessionID     string         `json:"session_id,omitempty"`
	AgentID       string         `json:"agent_id,omitempty"`
	WorkspaceID   string         `json:"workspace_id,omitempty"`
	OwnerUserID    string         `json:"owner_user_id,omitempty"`
	ContextSpaceID string         `json:"context_space_id,omitempty"`
	ProjectID      string         `json:"project_id,omitempty"`
	EventType     string         `json:"event_type"`
	Method           string         `json:"method"`
	ToolName         string         `json:"tool_name,omitempty"`
	TransportOutcome string         `json:"transport_outcome,omitempty"`
	Outcome          RequestOutcome `json:"outcome"`
	ErrorCode     string         `json:"error_code,omitempty"`
	ErrorMessage  string         `json:"error_message,omitempty"`
	MetadataJSON  string         `json:"metadata_json,omitempty"`
	StartedAt     time.Time      `json:"started_at"`
	CompletedAt   *time.Time     `json:"completed_at,omitempty"`
	DurationMs    int64          `json:"duration_ms"`
}

type ActivityFilter struct {
	WorkspaceID    uuid.UUID
	AgentID        *uuid.UUID
	ConnectionID   *uuid.UUID
	ContextSpaceID *uuid.UUID
	EventType      string
	ToolName       string
	Outcome        string
	From           *time.Time
	To             *time.Time
	Cursor         *activityCursor
	Limit          int
}

type ActivityPageDTO struct {
	Items      []ActivityEventDTO `json:"items"`
	NextCursor string             `json:"next_cursor,omitempty"`
	HasMore    bool               `json:"has_more"`
}

type ToolUsageDTO struct {
	ToolName string `json:"tool_name"`
	Count    int64  `json:"count"`
	Errors   int64  `json:"errors"`
}

type AgentSummaryDTO struct {
	AgentID           string         `json:"agent_id"`
	Connected         bool           `json:"connected"`
	ActiveConnections int64          `json:"active_connections"`
	TotalConnections  int64          `json:"total_connections"`
	TotalRequests     int64          `json:"total_requests"`
	SucceededRequests int64          `json:"succeeded_requests"`
	FailedRequests    int64          `json:"failed_requests"`
	RejectedRequests  int64          `json:"rejected_requests"`
	CancelledRequests int64          `json:"cancelled_requests"`
	AvgDurationMs     float64        `json:"avg_duration_ms"`
	LastActivityAt    *time.Time     `json:"last_activity_at,omitempty"`
	TopTools          []ToolUsageDTO `json:"top_tools"`
}

type ObservatorySummaryDTO struct {
	WorkspaceID            string         `json:"workspace_id"`
	ContextSpaceID         string         `json:"context_space_id,omitempty"`
	ConnectionMetricsScope string         `json:"connection_metrics_scope"`
	RegisteredAgents       int64          `json:"registered_agents"`
	ConnectedAgents        int64          `json:"connected_agents"`
	ActiveConnections      int64          `json:"active_connections"`
	TotalRequests24h       int64          `json:"total_requests_24h"`
	ErrorCount24h          int64          `json:"error_count_24h"`
	LastActivityAt         *time.Time     `json:"last_activity_at,omitempty"`
	TopTools               []ToolUsageDTO `json:"top_tools"`
}

type AgentConnectionStats struct {
	ActiveCount         int64
	LastActivityAt      *time.Time
	LatestClientName    string
	LatestClientVersion string
}

type activityCursor struct {
	StartedAt time.Time `json:"t"`
	ID        string    `json:"id"`
}

func encodeActivityCursor(startedAt time.Time, id uuid.UUID) string {
	raw, err := json.Marshal(activityCursor{
		StartedAt: startedAt.UTC(),
		ID:        id.String(),
	})
	if err != nil {
		return ""
	}
	return base64.RawURLEncoding.EncodeToString(raw)
}

func decodeActivityCursor(encoded string) (*activityCursor, error) {
	trimmed := strings.TrimSpace(encoded)
	if trimmed == "" {
		return nil, nil
	}
	raw, err := base64.RawURLEncoding.DecodeString(trimmed)
	if err != nil {
		return nil, fmt.Errorf("invalid cursor encoding: %w", err)
	}
	var cur activityCursor
	if err := json.Unmarshal(raw, &cur); err != nil {
		return nil, fmt.Errorf("invalid cursor payload: %w", err)
	}
	if cur.ID == "" || cur.StartedAt.IsZero() {
		return nil, fmt.Errorf("incomplete cursor")
	}
	if _, err := uuid.Parse(cur.ID); err != nil {
		return nil, fmt.Errorf("invalid cursor id")
	}
	return &cur, nil
}

func toConnectionDTO(c *McpAgentConnection) AgentConnectionDTO {
	return AgentConnectionDTO{
		ID:                c.ID.String(),
		SessionID:         c.SessionID,
		AgentID:           c.AgentID.String(),
		WorkspaceID:       c.WorkspaceID.String(),
		OwnerUserID:       c.OwnerUserID.String(),
		ContextSpaceID:    uuidPtrString(c.ContextSpaceID),
		ProjectID:         uuidPtrString(c.ProjectID),
		Transport:         c.Transport,
		Status:            c.Status,
		ClientName:        c.ClientName,
		ClientVersion:     c.ClientVersion,
		ClientTitle:       c.ClientTitle,
		ClientDescription: c.ClientDescription,
		ClientWebsiteURL:  c.ClientWebsiteURL,
		ProtocolVersion:   c.ProtocolVersion,
		RemoteAddr:        c.RemoteAddr,
		UserAgent:         c.UserAgent,
		DisconnectReason:  c.DisconnectReason,
		ErrorMessage:      c.ErrorMessage,
		ConnectedAt:       c.ConnectedAt,
		InitializedAt:     c.InitializedAt,
		LastActivityAt:    c.LastActivityAt,
		DisconnectedAt:    c.DisconnectedAt,
	}
}

func toActivityDTO(e *McpRequestEvent) ActivityEventDTO {
	eventType := e.EventType
	if eventType == "" {
		eventType = "request"
	}
	return ActivityEventDTO{
		ID:            e.ID.String(),
		RequestID:     e.RequestID,
		CorrelationID: e.CorrelationID,
		ConnectionID:  uuidPtrString(e.ConnectionID),
		SessionID:     e.SessionID,
		AgentID:       uuidPtrString(e.AgentID),
		WorkspaceID:   uuidPtrString(e.WorkspaceID),
		OwnerUserID:    uuidPtrString(e.OwnerUserID),
		ContextSpaceID: uuidPtrString(e.ContextSpaceID),
		ProjectID:      uuidPtrString(e.ProjectID),
		EventType:      eventType,
		Method:           e.Method,
		ToolName:         e.ToolName,
		TransportOutcome: e.TransportOutcome,
		Outcome:          e.Outcome,
		ErrorCode:     e.ErrorCode,
		ErrorMessage:  e.ErrorMessage,
		MetadataJSON:  e.MetadataJSON,
		StartedAt:     e.StartedAt,
		CompletedAt:   e.CompletedAt,
		DurationMs:    e.DurationMs,
	}
}

func toAgentEvent(e *McpRequestEvent) AgentEvent {
	eventType := e.EventType
	if eventType == "" || eventType == "request" {
		eventType = "request." + string(e.Outcome)
	}
	return AgentEvent{
		EventID:       e.ID.String(),
		Type:          eventType,
		Timestamp:     e.StartedAt,
		RequestID:     e.RequestID,
		CorrelationID: e.CorrelationID,
		ConnectionID:  uuidPtrString(e.ConnectionID),
		SessionID:     e.SessionID,
		AgentID:       uuidPtrString(e.AgentID),
		WorkspaceID:   uuidPtrString(e.WorkspaceID),
		OwnerUserID:    uuidPtrString(e.OwnerUserID),
		ContextSpaceID: uuidPtrString(e.ContextSpaceID),
		ProjectID:      uuidPtrString(e.ProjectID),
		Method:           e.Method,
		ToolName:         e.ToolName,
		TransportOutcome: e.TransportOutcome,
		Outcome:          e.Outcome,
		DurationMs:    e.DurationMs,
		ErrorCode:     e.ErrorCode,
		ErrorMessage:  e.ErrorMessage,
	}
}
