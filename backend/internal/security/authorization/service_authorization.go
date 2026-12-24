package authorization

import (
	"github.com/google/uuid"

	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

// ResourceScope identifies the workspace and optional resource boundary for an
// authorization check.
type ResourceScope struct {
	WorkspaceID uuid.UUID
	SpaceID     *uuid.UUID
}

// ServiceInterface is the global capability-based authorization contract
// injected into business modules via DI.
type ServiceInterface interface {
	Authorize(actor secid.Actor, scope ResourceScope, capability Capability) error
}

// Service is the single authoritative product-wide authorization evaluator.
type Service struct{}

// NewService constructs the global authorization service.
func NewService() *Service {
	return &Service{}
}

// Authorize enforces Referenzo's product-wide security invariants:
//   - Actor must hold a verified credential and non-nil ID.
//   - ActorType must be one of admin, agent, or collaborator.
//   - Workspace isolation is strictly enforced for ALL actors (including admins).
//     A nil actor.WorkspaceID is denied whenever a workspace scope is required.
//   - Context Space scope isolation is enforced when both actor and resource specify SpaceID.
//   - Admins receive full capabilities strictly within their authorized workspace.
//   - Agents receive zero implicit privileges and may never exercise administrative capabilities.
//   - Collaborators are always denied administrative capabilities and require explicit grants.
func (s *Service) Authorize(actor secid.Actor, scope ResourceScope, capability Capability) error {
	if !actor.CredentialOK || actor.ID == uuid.Nil {
		return shared.NewUnauthorizedError("Valid authenticated identity required")
	}

	if !actor.Type.IsValid() {
		return shared.NewForbiddenError("Unsupported actor type")
	}

	if !IsValidFormat(capability) {
		return shared.NewForbiddenError("Invalid capability identifier")
	}

	if scope.WorkspaceID != uuid.Nil {
		if actor.WorkspaceID == uuid.Nil || actor.WorkspaceID != scope.WorkspaceID {
			return shared.NewForbiddenError("Actor is not authorized for this workspace")
		}
	}

	if actor.SpaceID != nil && scope.SpaceID != nil && *actor.SpaceID != *scope.SpaceID {
		return shared.NewForbiddenError("Actor is not authorized for this context space")
	}

	switch actor.Type {
	case secid.ActorAdmin:
		return nil
	case secid.ActorAgent:
		if IsAdministrative(capability) {
			return shared.NewForbiddenError("Agent is denied administrative capability: " + string(capability))
		}
		if !actor.HasCapability(string(capability)) {
			return shared.NewForbiddenError("Agent lacks required capability: " + string(capability))
		}
		return nil
	case secid.ActorCollaborator:
		if IsAdministrative(capability) {
			return shared.NewForbiddenError("Collaborator is denied administrative capability: " + string(capability))
		}
		if !actor.HasCapability(string(capability)) {
			return shared.NewForbiddenError("Collaborator lacks required capability: " + string(capability))
		}
		return nil
	default:
		return shared.NewForbiddenError("Access denied")
	}
}
