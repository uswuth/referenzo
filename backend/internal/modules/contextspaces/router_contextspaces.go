package contextspaces

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/assets"
	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/proposals"
	"referenzo/backend/internal/modules/contextspaces/provenance"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/contextspaces/verification"
)

// Router is the parent Context Spaces router. It owns the shared prefix and
// actor middleware and delegates all endpoint registration to injected submodule routers.
type Router struct {
	SpaceController        *spaces.Controller        `di.inject:"contextspaces.controller"`
	SpacesRouter           *spaces.Router            `di.inject:"contextspaces.space_router"`
	NodesRouter            *nodes.Router             `di.inject:"contextspaces.node_router"`
	DirectivesRouter       *directives.Router        `di.inject:"contextspaces.directive_router"`
	RelationshipsRouter    *relationships.Router     `di.inject:"contextspaces.relationship_router"`
	AssetsRouter           *assets.Router            `di.inject:"contextspaces.asset_router"`
	ProvenanceController   *provenance.Controller    `di.inject:"contextspaces.provenance_controller"`
	VerificationController *verification.Controller  `di.inject:"contextspaces.verification_controller"`
	AccessRouter           *access.Router            `di.inject:"contextspaces.access_router"`
	ProposalsRouter        *proposals.Router         `di.inject:"contextspaces.proposal_router"`
	RetrievalController    *retrieval.Controller     `di.inject:"contextspaces.retrieval_controller"`
	ContextPacksController *contextpacks.Controller  `di.inject:"contextspaces.pack_controller"`
}

// RegisterRoutes composes child submodule routers under the shared workspace prefix.
func (r *Router) RegisterRoutes(api fiber.Router, authMiddleware fiber.Handler) {
	group := api.Group("/workspaces/:workspaceId/context-spaces", r.SpaceController.ActorMiddleware(authMiddleware))
	r.SpacesRouter.RegisterRoutes(group)

	nodesGroup := group.Group("/:spaceId/graphs/:graphId/nodes")
	r.NodesRouter.RegisterRoutes(nodesGroup)
	if r.ProvenanceController != nil {
		nodesGroup.Get("/:nodeId/provenance", r.ProvenanceController.List)
		nodesGroup.Post("/:nodeId/provenance", r.ProvenanceController.Record)
	}
	if r.VerificationController != nil {
		nodesGroup.Get("/:nodeId/verification", r.VerificationController.History)
		nodesGroup.Post("/:nodeId/verification/propose", r.VerificationController.Propose)
		nodesGroup.Post("/:nodeId/verification/decide", r.VerificationController.Decide)
		group.Get("/:spaceId/verification/queue", r.VerificationController.Queue)
	}

	if r.DirectivesRouter != nil {
		r.DirectivesRouter.RegisterRoutes(group.Group("/:spaceId/directives"))
	}
	if r.RelationshipsRouter != nil {
		r.RelationshipsRouter.RegisterRoutes(group.Group("/:spaceId/graphs/:graphId/relationships"))
	}
	if r.AssetsRouter != nil {
		r.AssetsRouter.RegisterRoutes(group.Group("/:spaceId/assets"))
	}
	if r.AccessRouter != nil {
		r.AccessRouter.RegisterRoutes(group.Group("/:spaceId/grants"))
	}
	if r.ProposalsRouter != nil {
		r.ProposalsRouter.RegisterRoutes(group.Group("/:spaceId/proposals"))
	}
	if r.RetrievalController != nil {
		group.Post("/:spaceId/retrieve", r.RetrievalController.Retrieve)
		group.Get("/:spaceId/retrievals", r.RetrievalController.ListDecisions)
		group.Get("/:spaceId/retrievals/:retrievalId", r.RetrievalController.GetDecision)
	}
	if r.ContextPacksController != nil {
		r.ContextPacksController.RegisterRoutes(group.Group("/:spaceId/context-packs"))
	}
}
