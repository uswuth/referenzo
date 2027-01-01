package mcptools

import (
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/modules/contextspaces/assets"
	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/pipeline"
	"referenzo/backend/internal/modules/contextspaces/proposals"
	"referenzo/backend/internal/modules/contextspaces/provenance"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/contextspaces/verification"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	secauthz "referenzo/backend/internal/security/authorization"
)

// Registrar attaches all Context Space MCP tools (discovery/read, context pack
// delivery, proposal submission, and proposal inspection/control) and 3 canonical
// read-only Resources onto each isolated MCP session server.
type Registrar struct {
	Spaces        spaces.ServiceInterface   `di.inject:"contextspaces.service"`
	Nodes         nodes.ServiceInterface    `di.inject:"contextspaces.node_service"`
	Directives    *directives.Service       `di.inject:"contextspaces.directive_service"`
	Relationships *relationships.Service    `di.inject:"contextspaces.relationship_service"`
	Assets        *assets.Service           `di.inject:"contextspaces.asset_service"`
	Provenance    *provenance.Service       `di.inject:"contextspaces.provenance_service"`
	Verification  *verification.Service     `di.inject:"contextspaces.verification_service"`
	Proposals     *proposals.Service        `di.inject:"contextspaces.proposal_service"`
	Retrieval     *retrieval.Service        `di.inject:"contextspaces.retrieval_service"`
	ContextPacks  *contextpacks.Service     `di.inject:"contextspaces.pack_service"`
	Pipeline      *pipeline.Service         `di.inject:"contextspaces.pipeline_service"`
	Authz         secauthz.ServiceInterface `di.inject:"security.authorization_service"`
}

// RegisterAll registers all read tools, context pack tools, pipeline tools,
// proposal tools, and canonical resources on the given per-session MCP server.
func (r *Registrar) RegisterAll(server *mcp.Server, actor mcpagents.SessionActor) {
	r.registerReadTools(server, actor)
	r.registerContextPackTools(server, actor)
	r.registerPipelineTools(server, actor)
	r.registerResources(server, actor)
	r.registerProposalTools(server, actor)
}

// Attach wires this Registrar onto the shared McpProtocolServer.
func (r *Registrar) Attach(srv *mcpagents.McpProtocolServer) {
	if srv == nil {
		return
	}
	srv.AddSessionRegistrar(r.RegisterAll)
}
