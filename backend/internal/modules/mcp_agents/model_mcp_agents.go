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
	ID              uuid.UUID      `gorm:"type:text;primaryKey"`
	WorkspaceID     uuid.UUID      `gorm:"type:text;not null;index"`
	OwnerUserID     uuid.UUID      `gorm:"type:text;not null;index"`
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
	ID            uuid.UUID `gorm:"type:text;primaryKey"`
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
	AgentID     uuid.UUID `gorm:"type:text;primaryKey"`
	CatalogSlug string    `gorm:"type:text;not null;default:''"`
	AvatarURL   string    `gorm:"type:text;not null;default:''"`
	SymbolKey   string    `gorm:"type:text;not null;default:'orbit'"`
	AccentColor string    `gorm:"type:text;not null;default:'#3B82F6'"`
	Animated    bool      `gorm:"not null;default:true"`
	UpdatedAt   time.Time `gorm:"not null"`
}

func (McpAgentProfile) TableName() string { return "mcp_agent_profiles" }

type McpCredential struct {
	ID         uuid.UUID  `gorm:"type:text;primaryKey"`
	AgentID    uuid.UUID  `gorm:"type:text;not null;index"`
	KeyPrefix  string     `gorm:"type:text;not null;index"`
	SecretHash string     `gorm:"type:text;not null;uniqueIndex"`
	RevokedAt  *time.Time `gorm:"index"`
	LastUsedAt *time.Time `gorm:""`
	ExpiresAt  *time.Time `gorm:""`
	CreatedAt  time.Time  `gorm:"not null"`
}

func (McpCredential) TableName() string { return "mcp_credentials" }

type McpPermission struct {
	ID        uuid.UUID `gorm:"type:text;primaryKey"`
	AgentID   uuid.UUID `gorm:"type:text;not null;uniqueIndex:idx_agent_scope"`
	Scope     string    `gorm:"type:text;not null;uniqueIndex:idx_agent_scope"`
	Allowed   bool      `gorm:"not null;default:true"`
	UpdatedAt time.Time `gorm:"not null"`
}

func (McpPermission) TableName() string { return "mcp_permissions" }

type McpConnectionEvent struct {
	ID        uuid.UUID `gorm:"type:text;primaryKey"`
	AgentID   uuid.UUID `gorm:"type:text;not null;index"`
	ActorID   uuid.UUID `gorm:"type:text;not null"`
	EventType string    `gorm:"type:text;not null;index"`
	Detail    string    `gorm:"type:text;not null;default:''"`
	CreatedAt time.Time `gorm:"not null;index"`
}

func (McpConnectionEvent) TableName() string { return "mcp_connection_events" }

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
	ID              string         `json:"id"`
	WorkspaceID     string         `json:"workspace_id"`
	OwnerUserID     string         `json:"owner_user_id"`
	Name            string         `json:"name"`
	Description     string         `json:"description"`
	Category        string         `json:"category"`
	CatalogSlug     string         `json:"catalog_slug,omitempty"`
	CanonicalName   string         `json:"canonical_name,omitempty"`
	Vendor          string         `json:"vendor,omitempty"`
	IconURL         string         `json:"icon_url,omitempty"`
	IconSource      string         `json:"icon_source,omitempty"`
	AvatarURL       string         `json:"avatar_url,omitempty"`
	Transport       AgentTransport `json:"transport"`
	Status          AgentStatus    `json:"status"`
	SymbolKey       string         `json:"symbol_key"`
	AccentColor     string         `json:"accent_color"`
	Animated        bool           `json:"animated"`
	Scopes          []string       `json:"scopes"`
	KeyPrefix       string         `json:"key_prefix,omitempty"`
	CredentialValid bool           `json:"credential_valid"`
	LastConnectedAt *time.Time     `json:"last_connected_at,omitempty"`
	CreatedAt       time.Time      `json:"created_at"`
}

type AgentWithSecretDTO struct {
	Agent  AgentDTO `json:"agent"`
	Secret string   `json:"secret"`
}
