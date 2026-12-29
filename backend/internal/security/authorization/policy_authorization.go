package authorization

import (
	"github.com/google/uuid"

	secid "referenzo/backend/internal/security/identity"
)

// DefaultViewerCapabilities returns strictly read-only capabilities for an
// active workspace viewer (SEC-01).
func DefaultViewerCapabilities() map[string]bool {
	return map[string]bool{
		string(CapWorkspaceRead): true,
		string(CapAgentsRead):    true,
		"context_space.read":     true,
		"directive.read":         true,
		"canvas.read":            true,
		"relationship.read":      true,
		"asset.read":             true,
		"provenance.read":        true,
		"verification.read":      true,
		"context.retrieve":       true,
	}
}

// DefaultCollaboratorCapabilities returns the baseline non-administrative
// capabilities for an active workspace collaborator (member role).
// Permanent/hard deletion (canvas.node.hard_delete) and space/directive archive
// or restore remain admin-only (SEC-02).
func DefaultCollaboratorCapabilities() map[string]bool {
	return map[string]bool{
		string(CapWorkspaceRead): true,
		string(CapAgentsRead):    true,
		"context_space.read":     true,
		"directive.read":         true,
		"directive.create":       true,
		"directive.update":       true,
		"canvas.read":            true,
		"canvas.edit":            true,
		"canvas.node.create":     true,
		"canvas.node.update":     true,
		"canvas.node.delete":     true,
		"canvas.node.archive":    true,
		"canvas.node.restore":    true,
		"canvas.node.move":       true,
		"relationship.read":      true,
		"relationship.create":    true,
		"relationship.update":    true,
		"relationship.delete":    true,
		"asset.read":             true,
		"asset.create":           true,
		"asset.update":           true,
		"canvas.asset.add":       true,
		"canvas.asset.remove":    true,
		"provenance.read":        true,
		"provenance.record":      true,
		"verification.read":      true,
		"verification.propose":   true,
		"verification.decide":    true,
		"context.retrieve":       true,
		"retrieval.explain.read": true,
		"proposal.create":        true,
		"proposal.read":          true,
		"proposal.cancel":        true,
	}
}

// CapabilitiesFromMcpScopes maps server-verified MCP agent permission scopes into
// explicit capability grants.
//
// Invariant: MCP scopes never grant administrative capabilities (agents.manage,
// credentials.manage, permissions.manage, workspace.update, workspace.archive,
// context_space.archive, context_space.restore, canvas.node.hard_delete,
// verification.decide) and never grant implicit write access beyond the explicit scope.
func CapabilitiesFromMcpScopes(scopes []string) map[string]bool {
	caps := make(map[string]bool)
	for _, s := range scopes {
		switch s {
		case "context:read":
			caps[string(CapWorkspaceRead)] = true
			caps["context_space.read"] = true
			caps["directive.read"] = true
			caps["canvas.read"] = true
			caps["relationship.read"] = true
			caps["asset.read"] = true
			caps["provenance.read"] = true
			caps["verification.read"] = true
			caps["context.retrieve"] = true
			caps["retrieval.explain.read"] = true
			caps["proposal.read"] = true
		case "context:write":
			caps["context_space.create"] = true
			caps["context_space.update"] = true
			caps["canvas.edit"] = true
			caps["proposal.create"] = true
		case "nodes:inspect":
			caps["canvas.read"] = true
			caps["relationship.read"] = true
			caps["provenance.read"] = true
			caps["verification.read"] = true
		case "nodes:write":
			caps["canvas.node.create"] = true
			caps["canvas.node.update"] = true
			caps["canvas.node.delete"] = true
			caps["canvas.node.archive"] = true
			caps["canvas.node.move"] = true
			caps["relationship.create"] = true
			caps["relationship.update"] = true
			caps["relationship.delete"] = true
			caps["provenance.record"] = true
			caps["verification.propose"] = true
			caps["proposal.create"] = true
			caps["proposal.cancel"] = true
		case "assets:read":
			caps["canvas.read"] = true
			caps["asset.read"] = true
		case string(CapWorkspaceRead),
			"context_space.read",
			"context_space.create",
			"context_space.update",
			"directive.read",
			"canvas.read",
			"canvas.edit",
			"canvas.node.create",
			"canvas.node.update",
			"canvas.node.delete",
			"canvas.node.archive",
			"canvas.node.move",
			"relationship.read",
			"relationship.create",
			"relationship.update",
			"relationship.delete",
			"asset.read",
			"provenance.read",
			"provenance.record",
			"verification.read",
			"verification.propose",
			"context.retrieve",
			"retrieval.explain.read",
			"proposal.create",
			"proposal.read",
			"proposal.cancel",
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
	case "viewer":
		return secid.Actor{
			ID:           userID,
			Type:         secid.ActorCollaborator,
			WorkspaceID:  workspaceID,
			CredentialOK: true,
			Capabilities: DefaultViewerCapabilities(),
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
