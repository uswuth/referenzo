package authorization

import "strings"

// Capability is a product-wide permission identifier evaluated by Service.Authorize.
// Core platform capabilities are declared here; domain modules may declare their own
// namespaced Capability constants and register them with the global registry.
type Capability string

const (
	// Workspace capabilities
	CapWorkspaceRead    Capability = "workspace.read"
	CapWorkspaceCreate  Capability = "workspace.create"
	CapWorkspaceUpdate  Capability = "workspace.update"
	CapWorkspaceArchive Capability = "workspace.archive"

	// Administrative capabilities (denied to collaborators and never implicitly granted to agents)
	CapPermissionsManage Capability = "permissions.manage"
	CapAgentsRead        Capability = "agents.read"
	CapAgentsManage      Capability = "agents.manage"
	CapCredentialsManage Capability = "credentials.manage"

	// Context Space domain capabilities
	CapSpaceRead     Capability = "context_space.read"
	CapSpaceCreate   Capability = "context_space.create"
	CapSpaceUpdate   Capability = "context_space.update"
	CapSpaceArchive  Capability = "context_space.archive"
	CapSpaceRestore  Capability = "context_space.restore"
	CapDirectiveRead    Capability = "directive.read"
	CapDirectiveArchive Capability = "directive.archive"
	CapDirectiveRestore Capability = "directive.restore"
	CapCanvasHardDel Capability = "canvas.node.hard_delete"
	CapVerifDecide   Capability = "verification.decide"
)

// administrativeCapabilities cannot be exercised by collaborators or escalated to by agents.
var administrativeCapabilities = map[Capability]struct{}{
	CapWorkspaceCreate:   {},
	CapWorkspaceUpdate:   {},
	CapWorkspaceArchive:  {},
	CapPermissionsManage: {},
	CapAgentsManage:      {},
	CapCredentialsManage: {},
	CapCanvasHardDel:     {},
	CapSpaceArchive:      {},
	CapSpaceRestore:      {},
	CapDirectiveArchive:  {},
	CapDirectiveRestore:  {},
}

// IsAdministrative reports whether cap requires administrative authorization.
func IsAdministrative(cap Capability) bool {
	_, ok := administrativeCapabilities[cap]
	return ok
}

// IsValidFormat checks that a capability string is non-empty and trimmed.
func IsValidFormat(cap Capability) bool {
	s := string(cap)
	return s != "" && strings.TrimSpace(s) == s
}
