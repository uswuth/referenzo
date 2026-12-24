package authorization

import (
	"github.com/google/uuid"

	secid "referenzo/backend/internal/security/identity"
)

// DefaultCollaboratorCapabilities returns the baseline non-administrative
// capabilities for an active workspace collaborator.
func DefaultCollaboratorCapabilities() map[string]bool {
	return map[string]bool{
		string(CapWorkspaceRead): true,
		string(CapAgentsRead):    true,
		"context_space.read":     true,
		"canvas.read":            true,
		"canvas.edit":            true,
		"canvas.node.create":     true,
		"canvas.node.update":     true,
		"canvas.node.delete":     true,
		"canvas.node.move":       true,
		"canvas.asset.add":       true,
		"canvas.asset.remove":    true,
	}
}

// CapabilitiesFromMcpScopes maps server-verified MCP agent permission scopes into
// explicit capability grants.
//
// Invariant: MCP scopes never grant administrative capabilities (agents.manage,
// credentials.manage, permissions.manage, workspace.update, workspace.archive)
// and never grant implicit write access beyond the explicit scope.
func CapabilitiesFromMcpScopes(scopes []string) map[string]bool {
	caps := make(map[string]bool)
	for _, s := range scopes {
		switch s {
		case "context:read":
			caps[string(CapWorkspaceRead)] = true
			caps["context_space.read"] = true
			caps["canvas.read"] = true
		case "context:write":
			caps["context_space.create"] = true
			caps["context_space.update"] = true
			caps["canvas.edit"] = true
		case "nodes:inspect":
			caps["canvas.read"] = true
		case "nodes:write":
			caps["canvas.node.create"] = true
			caps["canvas.node.update"] = true
			caps["canvas.node.delete"] = true
			caps["canvas.node.move"] = true
		case "assets:read":
			caps["canvas.read"] = true
		case string(CapWorkspaceRead),
			"context_space.read",
			"context_space.create",
			"context_space.update",
			"context_space.archive",
			"canvas.read",
			"canvas.edit",
			"canvas.node.create",
			"canvas.node.update",
			"canvas.node.delete",
			"canvas.node.move",
			"canvas.asset.add",
			"canvas.asset.remove":
			caps[s] = true
		}
	}
	return caps
}

// ActorFromWorkspaceMembership adapts legacy WorkspaceMember storage fields
// (isOwner, role, status) into the canonical product-wide Actor contract.
// Only "active" memberships are accepted when isOwner is false.
func ActorFromWorkspaceMembership(workspaceID, userID uuid.UUID, isOwner bool, role string, status string) (secid.Actor, bool) {
	if isOwner {
		return secid.Actor{
			ID:           userID,
			Type:         secid.ActorAdmin,
			WorkspaceID:  workspaceID,
			CredentialOK: true,
		}, true
	}
	if status != "active" {
		return secid.Actor{}, false
	}
	switch role {
	case "owner", "admin":
		return secid.Actor{
			ID:           userID,
			Type:         secid.ActorAdmin,
			WorkspaceID:  workspaceID,
			CredentialOK: true,
		}, true
	default:
		return secid.Actor{
			ID:           userID,
			Type:         secid.ActorCollaborator,
			WorkspaceID:  workspaceID,
			CredentialOK: true,
			Capabilities: DefaultCollaboratorCapabilities(),
		}, true
	}
}
