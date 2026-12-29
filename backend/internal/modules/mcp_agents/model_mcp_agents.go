package mcpagents

import (
	"time"

	"github.com/google/uuid"
)

type AgentTransport string

const (
	TransportStdio        AgentTransport = "stdio"
	TransportHTTPLoopback AgentTransport = "http_loopback"
)

type AgentStatus string

const (
	AgentStatusIdle         AgentStatus = "idle"
	AgentStatusActive       AgentStatus = "active"
	AgentStatusProcessing   AgentStatus = "processing"
	AgentStatusDisconnected AgentStatus = "disconnected"
	AgentStatusError        AgentStatus = "error"
	AgentStatusRevoked      AgentStatus = "revoked"
)

type McpAgent struct {
	ID              uuid.UUID      `gorm:"type:uuid;primaryKey"`
	WorkspaceID     uuid.UUID      `gorm:"type:uuid;not null;index"`
	OwnerUserID     uuid.UUID      `gorm:"type:uuid;not null;index"`
	Name            string         `gorm:"type:text;not null"`
	Description     string         `gorm:"type:text;not null;default:''"`
	Category        string         `gorm:"type:text;not null;default:'coding_harness'"`
	Transport       AgentTransport `gorm:"type:text;not null;default:'stdio'"`
	Status          AgentStatus    `gorm:"type:text;not null;default:'idle';index"`
	LastConnectedAt *time.Time     `gorm:""`
	CreatedAt       time.Time      `gorm:"not null"`
	UpdatedAt       time.Time      `gorm:"not null"`
}

func (McpAgent) TableName() string { return "mcp_agents" }

// McpAgentCatalog stores curated metadata and server-hosted logo references for known AI harnesses.
// A catalog match is purely descriptive metadata; it never verifies an agent's identity.
type McpAgentCatalog struct {
	ID            uuid.UUID `gorm:"type:uuid;primaryKey"`
	Slug          string    `gorm:"type:text;not null;uniqueIndex"`
	CanonicalName string    `gorm:"type:text;not null"`
	Vendor        string    `gorm:"type:text;not null"`
	AgentType     string    `gorm:"type:text;not null"`
	IconFile      string    `gorm:"type:text;not null"`
	IconURL       string    `gorm:"type:text;not null"`
	IconSource    string    `gorm:"type:text;not null"`
	IconLicense   string    `gorm:"type:text;not null"`
	WebsiteURL    string    `gorm:"type:text;not null;default:''"`
	CreatedAt     time.Time `gorm:"not null"`
	UpdatedAt     time.Time `gorm:"not null"`
}

func (McpAgentCatalog) TableName() string { return "mcp_agent_catalog" }

// McpAgentProfile stores controlled visual identity tokens (never untrusted SVG markup).
type McpAgentProfile struct {
	AgentID     uuid.UUID `gorm:"type:uuid;primaryKey"`
	CatalogSlug string    `gorm:"type:text;not null;default:''"`
	AvatarURL   string    `gorm:"type:text;not null;default:''"`
	SymbolKey   string    `gorm:"type:text;not null;default:'orbit'"`
	AccentColor string    `gorm:"type:text;not null;default:'#3B82F6'"`
	Animated    bool      `gorm:"not null;default:true"`
	UpdatedAt   time.Time `gorm:"not null"`
}

func (McpAgentProfile) TableName() string { return "mcp_agent_profiles" }

type McpCredential struct {
	ID         uuid.UUID  `gorm:"type:uuid;primaryKey"`
	AgentID    uuid.UUID  `gorm:"type:uuid;not null;index"`
	KeyPrefix  string     `gorm:"type:text;not null;index"`
	SecretHash string     `gorm:"type:text;not null;uniqueIndex"`
	RevokedAt  *time.Time `gorm:"index"`
	LastUsedAt *time.Time `gorm:""`
	ExpiresAt  *time.Time `gorm:""`
	CreatedAt  time.Time  `gorm:"not null"`
}

func (McpCredential) TableName() string { return "mcp_credentials" }

type McpPermission struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey"`
	AgentID   uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_agent_scope"`
	Scope     string    `gorm:"type:text;not null;uniqueIndex:idx_agent_scope"`
	Allowed   bool      `gorm:"not null;default:true"`
	UpdatedAt time.Time `gorm:"not null"`
}

func (McpPermission) TableName() string { return "mcp_permissions" }

type McpConnectionEvent struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey"`
	AgentID   uuid.UUID `gorm:"type:uuid;not null;index"`
	ActorID   uuid.UUID `gorm:"type:uuid;not null"`
	EventType string    `gorm:"type:text;not null;index"`
	Detail    string    `gorm:"type:text;not null;default:''"`
	CreatedAt time.Time `gorm:"not null;index"`
}

func (McpConnectionEvent) TableName() string { return "mcp_connection_events" }

type ConnectionStatus string

const (
	ConnectionStatusConnecting   ConnectionStatus = "connecting"
	ConnectionStatusInitialized  ConnectionStatus = "initialized"
	ConnectionStatusDisconnected ConnectionStatus = "disconnected"
	ConnectionStatusFailed       ConnectionStatus = "failed"
)

type RequestOutcome string

const (
	OutcomeRequested RequestOutcome = "requested"
	OutcomeExecuting RequestOutcome = "executing"
	OutcomeSucceeded RequestOutcome = "succeeded"
	OutcomeFailed    RequestOutcome = "failed"
	OutcomeRejected  RequestOutcome = "rejected"
	OutcomeCancelled RequestOutcome = "cancelled"
)

// McpAgentConnection records an actual MCP client session linked to an authenticated agent.
// One registered McpAgent may have multiple concurrent or historical connections.
// Client-declared fields (ClientName, ClientVersion, etc.) are display metadata, not verified identity.
type McpAgentConnection struct {
	ID                uuid.UUID        `gorm:"type:uuid;primaryKey"`
	SessionID         string           `gorm:"type:text;not null;uniqueIndex"`
	AgentID           uuid.UUID        `gorm:"type:uuid;not null;index;index:idx_conn_ws_agent_time,priority:2"`
	WorkspaceID       uuid.UUID        `gorm:"type:uuid;not null;index;index:idx_conn_ws_agent_time,priority:1"`
	OwnerUserID       uuid.UUID        `gorm:"type:uuid;not null;index"`
	ContextSpaceID    *uuid.UUID       `gorm:"type:uuid;index"`
	ProjectID         *uuid.UUID       `gorm:"type:uuid;index"`
	Transport         AgentTransport   `gorm:"type:text;not null;default:'http_loopback'"`
	Status            ConnectionStatus `gorm:"type:text;not null;default:'connecting';index;index:idx_conn_active_stale,priority:2"`
	ClientName        string           `gorm:"type:text;not null;default:''"`
	ClientVersion     string           `gorm:"type:text;not null;default:''"`
	ClientTitle       string           `gorm:"type:text;not null;default:''"`
	ClientDescription string           `gorm:"type:text;not null;default:''"`
	ClientWebsiteURL  string           `gorm:"type:text;not null;default:''"`
	ClientIconsJSON   string           `gorm:"type:text;not null;default:''"`
	ProtocolVersion   string           `gorm:"type:text;not null;default:''"`
	RemoteAddr        string           `gorm:"type:text;not null;default:''"`
	UserAgent         string           `gorm:"type:text;not null;default:''"`
	DisconnectReason  string           `gorm:"type:text;not null;default:''"`
	ErrorMessage      string           `gorm:"type:text;not null;default:''"`
	ConnectedAt       time.Time        `gorm:"not null;index;index:idx_conn_ws_agent_time,priority:3"`
	InitializedAt     *time.Time       `gorm:""`
	LastActivityAt    time.Time        `gorm:"not null;index;index:idx_conn_active_stale,priority:3"`
	DisconnectedAt    *time.Time       `gorm:"index:idx_conn_active_stale,priority:1"`
}

func (McpAgentConnection) TableName() string { return "mcp_agent_connections" }

// McpRequestEvent records the instrumented lifecycle of an MCP request or tool invocation.
// Sensitive payloads and credentials are never stored.
type McpRequestEvent struct {
	ID            uuid.UUID      `gorm:"type:uuid;primaryKey"`
	RequestID     string         `gorm:"type:text;not null;index"`
	CorrelationID string         `gorm:"type:text;not null;index"`
	ConnectionID  *uuid.UUID     `gorm:"type:uuid;index"`
	SessionID     string         `gorm:"type:text;not null;default:'';index"`
	AgentID       *uuid.UUID     `gorm:"type:uuid;index;index:idx_req_ws_agent_time,priority:2"`
	WorkspaceID   *uuid.UUID     `gorm:"type:uuid;index;index:idx_req_ws_time,priority:1;index:idx_req_ws_agent_time,priority:1"`
	OwnerUserID   *uuid.UUID     `gorm:"type:uuid;index"`
	ContextSpaceID *uuid.UUID    `gorm:"type:uuid;index"`
	ProjectID     *uuid.UUID     `gorm:"type:uuid;index"`
	EventType     string         `gorm:"type:text;not null;default:'request';index"`
	Method           string         `gorm:"type:text;not null;index"`
	ToolName         string         `gorm:"type:text;not null;default:'';index"`
	TransportOutcome string         `gorm:"type:text;not null;default:'succeeded'"`
	Outcome          RequestOutcome `gorm:"type:text;not null;index"`
	ErrorCode     string         `gorm:"type:text;not null;default:''"`
	ErrorMessage  string         `gorm:"type:text;not null;default:''"`
	MetadataJSON  string         `gorm:"type:text;not null;default:''"`
	StartedAt     time.Time      `gorm:"not null;index;index:idx_req_ws_time,priority:2;index:idx_req_ws_agent_time,priority:3"`
	CompletedAt   *time.Time     `gorm:""`
	DurationMs    int64          `gorm:"not null;default:0"`
}

func (McpRequestEvent) TableName() string { return "mcp_request_events" }

// ConnectionInitUpdate holds client-declared metadata captured during MCP initialize.
type ConnectionInitUpdate struct {
	ClientName        string
	ClientVersion     string
	ClientTitle       string
	ClientDescription string
	ClientWebsiteURL  string
	ClientIconsJSON   string
	ProtocolVersion   string
	InitializedAt     time.Time
}

// AgentEvent is the decoupled real-time event published to EventPublisher for Observatory delivery.
type AgentEvent struct {
	EventID       string         `json:"event_id,omitempty"`
	Type          string         `json:"type"`
	Timestamp     time.Time      `json:"timestamp"`
	RequestID     string         `json:"request_id,omitempty"`
	CorrelationID string         `json:"correlation_id,omitempty"`
	ConnectionID  string         `json:"connection_id,omitempty"`
	SessionID     string         `json:"session_id,omitempty"`
	AgentID       string         `json:"agent_id,omitempty"`
	WorkspaceID   string         `json:"workspace_id,omitempty"`
	OwnerUserID    string         `json:"owner_user_id,omitempty"`
	ContextSpaceID string         `json:"context_space_id,omitempty"`
	ProjectID      string         `json:"project_id,omitempty"`
	Method           string         `json:"method,omitempty"`
	ToolName         string         `json:"tool_name,omitempty"`
	TransportOutcome string         `json:"transport_outcome,omitempty"`
	Outcome          RequestOutcome `json:"outcome,omitempty"`
	ClientName    string         `json:"client_name,omitempty"`
	ClientVersion string         `json:"client_version,omitempty"`
	DurationMs    int64          `json:"duration_ms,omitempty"`
	ErrorCode     string         `json:"error_code,omitempty"`
	ErrorMessage  string         `json:"error_message,omitempty"`
}

type CreateAgentRequest struct {
	Name        string         `json:"name" validate:"required,min=2,max=80"`
	Description string         `json:"description" validate:"max=300"`
	Category    string         `json:"category" validate:"max=60"`
	CatalogSlug string         `json:"catalog_slug" validate:"omitempty,max=64"`
	AvatarURL   string         `json:"avatar_url" validate:"omitempty,httpurl,max=500"`
	Transport   AgentTransport `json:"transport" validate:"required,oneof=stdio http_loopback"`
	SymbolKey   string         `json:"symbol_key" validate:"omitempty,oneof=orbit hexagon prism pulse nodes shield"`
	AccentColor string         `json:"accent_color" validate:"omitempty,hexcolor"`
	Animated    *bool          `json:"animated"`
	Scopes      []string       `json:"scopes" validate:"max=20,dive,min=3,max=64"`
}

type UpdatePermissionsRequest struct {
	Scopes []string `json:"scopes" validate:"required,max=20,dive,min=3,max=64"`
}

type AgentCatalogDTO struct {
	Slug          string `json:"slug"`
	CanonicalName string `json:"canonical_name"`
	Vendor        string `json:"vendor"`
	AgentType     string `json:"agent_type"`
	IconURL       string `json:"icon_url"`
	IconSource    string `json:"icon_source"`
	IconLicense   string `json:"icon_license"`
	WebsiteURL    string `json:"website_url"`
}

type AgentDTO struct {
	ID                  string         `json:"id"`
	WorkspaceID         string         `json:"workspace_id"`
	OwnerUserID         string         `json:"owner_user_id"`
	Name                string         `json:"name"`
	Description         string         `json:"description"`
	Category            string         `json:"category"`
	CatalogSlug         string         `json:"catalog_slug,omitempty"`
	CanonicalName       string         `json:"canonical_name,omitempty"`
	Vendor              string         `json:"vendor,omitempty"`
	IconURL             string         `json:"icon_url,omitempty"`
	IconSource          string         `json:"icon_source,omitempty"`
	AvatarURL           string         `json:"avatar_url,omitempty"`
	Transport           AgentTransport `json:"transport"`
	Status              AgentStatus    `json:"status"`
	SymbolKey           string         `json:"symbol_key"`
	AccentColor         string         `json:"accent_color"`
	Animated            bool           `json:"animated"`
	Scopes              []string       `json:"scopes"`
	KeyPrefix           string         `json:"key_prefix,omitempty"`
	CredentialValid     bool           `json:"credential_valid"`
	ActiveConnections   int64          `json:"active_connections"`
	Connected           bool           `json:"connected"`
	LatestClientName    string         `json:"latest_client_name,omitempty"`
	LatestClientVersion string         `json:"latest_client_version,omitempty"`
	CurrentActivity     string         `json:"current_activity,omitempty"`
	LastActivityAt      *time.Time     `json:"last_activity_at,omitempty"`
	LastConnectedAt     *time.Time     `json:"last_connected_at,omitempty"`
	CreatedAt           time.Time      `json:"created_at"`
}

type AgentWithSecretDTO struct {
	Agent  AgentDTO `json:"agent"`
	Secret string   `json:"secret"`
}
