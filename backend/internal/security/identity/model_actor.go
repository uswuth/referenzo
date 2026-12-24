package identity

import "github.com/google/uuid"

// ActorType is the single product-wide classification of every authenticated actor
// in Referenzo. Individual business modules must never redefine this type.
type ActorType string

const (
	ActorAdmin        ActorType = "admin"
	ActorAgent        ActorType = "agent"
	ActorCollaborator ActorType = "collaborator"
)

// IsValid reports whether t is one of the canonical Referenzo actor types.
func (t ActorType) IsValid() bool {
	switch t {
	case ActorAdmin, ActorAgent, ActorCollaborator:
		return true
	default:
		return false
	}
}

// Actor is the canonical product-wide identity contract evaluated by the global
// authorization layer across all Referenzo modules.
type Actor struct {
	// ID is the stable identifier of the acting principal (human user ID or MCP agent ID).
	ID uuid.UUID
	// Type classifies the actor as admin, agent, or collaborator.
	Type ActorType
	// WorkspaceID is the authenticated workspace boundary for this request.
	WorkspaceID uuid.UUID
	// SpaceID optionally restricts an actor to a single Context Space.
	SpaceID *uuid.UUID
	// AgentID is set when Type is ActorAgent (typically equal to ID).
	AgentID *uuid.UUID
	// CredentialID optionally identifies the verified credential (e.g. MCP credential or session ID).
	CredentialID *uuid.UUID
	// CredentialOK must be true only after server-side credential verification succeeds.
	CredentialOK bool
	// Capabilities holds explicit capability grants for agent and collaborator actors.
	// Keys are capability strings owned by the global layer or individual domains.
	Capabilities map[string]bool
}

// HasCapability reports whether the actor holds an explicit grant for cap.
func (a Actor) HasCapability(cap string) bool {
	if a.Capabilities == nil {
		return false
	}
	return a.Capabilities[cap]
}
