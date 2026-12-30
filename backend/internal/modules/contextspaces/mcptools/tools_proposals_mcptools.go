package mcptools

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/modules/contextspaces/proposals"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
)

func (r *Registrar) requireActionCap(actor secid.Actor, spaceID uuid.UUID, actionCap secauthz.Capability) error {
	if err := r.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: actor.WorkspaceID, SpaceID: &spaceID}, actionCap); err != nil {
		return mapMCPToolError(err)
	}
	return nil
}

func (r *Registrar) registerProposalTools(server *mcp.Server, sa mcpagents.SessionActor) {
	actor := actorFromSession(sa)

	// --- 7 Proposal Submission Tools (approval-gated; no direct mutations) ---

	// 1. referenzo_propose_create_node
	type proposeCreateNodeArgs struct {
		SpaceID        string         `json:"space_id"`
		IdempotencyKey string         `json:"idempotency_key"`
		Payload        map[string]any `json:"payload"`
		Rationale      string         `json:"rationale,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_propose_create_node",
		Description: "Submit an approval-gated proposal to create a Context Node (supports structured content_doc).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args proposeCreateNodeArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		if err := r.requireActionCap(actor, spaceID, "canvas.node.create"); err != nil {
			return nil, nil, err
		}
		dto, err := r.Proposals.Create(ctx, sa.WorkspaceID, spaceID, actor, proposals.CreateRequest{
			TargetKind:     "node",
			Operation:      "create",
			IdempotencyKey: args.IdempotencyKey,
			Payload:        args.Payload,
			Rationale:      args.Rationale,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 2. referenzo_propose_update_node
	type proposeNodeMutationArgs struct {
		SpaceID        string         `json:"space_id"`
		NodeID         string         `json:"node_id"`
		BaseVersion    int64          `json:"base_version"`
		IdempotencyKey string         `json:"idempotency_key"`
		Payload        map[string]any `json:"payload"`
		Rationale      string         `json:"rationale,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_propose_update_node",
		Description: "Submit an approval-gated proposal to update an active Context Node (requires base_version; cannot restore archived nodes).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args proposeNodeMutationArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		nodeID, err := parseUUIDArg(args.NodeID, "node_id")
		if err != nil {
			return nil, nil, err
		}
		if err := r.requireActionCap(actor, spaceID, "canvas.node.update"); err != nil {
			return nil, nil, err
		}
		nodeStr := nodeID.String()
		bv := args.BaseVersion
		dto, err := r.Proposals.Create(ctx, sa.WorkspaceID, spaceID, actor, proposals.CreateRequest{
			TargetKind:     "node",
			TargetNodeID:   &nodeStr,
			Operation:      "update",
			BaseVersion:    &bv,
			IdempotencyKey: args.IdempotencyKey,
			Payload:        args.Payload,
			Rationale:      args.Rationale,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 3. referenzo_propose_move_node
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_propose_move_node",
		Description: "Submit an approval-gated proposal to move an ordinary Context Node within its Directive (rejects Master Nodes, cycles, cross-Directive moves).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args proposeNodeMutationArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		nodeID, err := parseUUIDArg(args.NodeID, "node_id")
		if err != nil {
			return nil, nil, err
		}
		if err := r.requireActionCap(actor, spaceID, "canvas.node.move"); err != nil {
			return nil, nil, err
		}
		nodeStr := nodeID.String()
		bv := args.BaseVersion
		dto, err := r.Proposals.Create(ctx, sa.WorkspaceID, spaceID, actor, proposals.CreateRequest{
			TargetKind:     "node",
			TargetNodeID:   &nodeStr,
			Operation:      "move",
			BaseVersion:    &bv,
			IdempotencyKey: args.IdempotencyKey,
			Payload:        args.Payload,
			Rationale:      args.Rationale,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 4. referenzo_propose_archive_node (ordinary nodes only; no Master Nodes/Directives/Spaces)
	type proposeArchiveNodeArgs struct {
		SpaceID        string `json:"space_id"`
		NodeID         string `json:"node_id"`
		BaseVersion    int64  `json:"base_version"`
		IdempotencyKey string `json:"idempotency_key"`
		Rationale      string `json:"rationale,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_propose_archive_node",
		Description: "Submit an approval-gated proposal to soft-archive an ordinary Context Node (Master Nodes, Directives, Spaces, and hard deletion are prohibited).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args proposeArchiveNodeArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		nodeID, err := parseUUIDArg(args.NodeID, "node_id")
		if err != nil {
			return nil, nil, err
		}
		if err := r.requireActionCap(actor, spaceID, "canvas.node.archive"); err != nil {
			return nil, nil, err
		}
		nodeStr := nodeID.String()
		bv := args.BaseVersion
		dto, err := r.Proposals.Create(ctx, sa.WorkspaceID, spaceID, actor, proposals.CreateRequest{
			TargetKind:     "node",
			TargetNodeID:   &nodeStr,
			Operation:      "archive",
			BaseVersion:    &bv,
			IdempotencyKey: args.IdempotencyKey,
			Payload:        map[string]any{},
			Rationale:      args.Rationale,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 5. referenzo_propose_create_relationship
	type proposeCreateRelArgs struct {
		SpaceID        string         `json:"space_id"`
		IdempotencyKey string         `json:"idempotency_key"`
		Payload        map[string]any `json:"payload"`
		Rationale      string         `json:"rationale,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_propose_create_relationship",
		Description: "Submit an approval-gated proposal to create an intra-graph typed semantic relationship.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args proposeCreateRelArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		if err := r.requireActionCap(actor, spaceID, "relationship.create"); err != nil {
			return nil, nil, err
		}
		dto, err := r.Proposals.Create(ctx, sa.WorkspaceID, spaceID, actor, proposals.CreateRequest{
			TargetKind:     "relationship",
			Operation:      "create",
			IdempotencyKey: args.IdempotencyKey,
			Payload:        args.Payload,
			Rationale:      args.Rationale,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 6. referenzo_propose_delete_relationship
	type proposeDeleteRelArgs struct {
		SpaceID        string `json:"space_id"`
		RelationshipID string `json:"relationship_id"`
		BaseVersion    int64  `json:"base_version"`
		IdempotencyKey string `json:"idempotency_key"`
		Rationale      string `json:"rationale,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_propose_delete_relationship",
		Description: "Submit an approval-gated proposal to delete an intra-graph relationship (requires base_version).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args proposeDeleteRelArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		relID, err := parseUUIDArg(args.RelationshipID, "relationship_id")
		if err != nil {
			return nil, nil, err
		}
		if err := r.requireActionCap(actor, spaceID, "relationship.delete"); err != nil {
			return nil, nil, err
		}
		relStr := relID.String()
		bv := args.BaseVersion
		dto, err := r.Proposals.Create(ctx, sa.WorkspaceID, spaceID, actor, proposals.CreateRequest{
			TargetKind:           "relationship",
			TargetRelationshipID: &relStr,
			Operation:            "delete",
			BaseVersion:          &bv,
			IdempotencyKey:       args.IdempotencyKey,
			Payload:              map[string]any{},
			Rationale:            args.Rationale,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 7. referenzo_propose_verification
	type proposeVerifArgs struct {
		SpaceID        string `json:"space_id"`
		NodeID         string `json:"node_id"`
		BaseVersion    int64  `json:"base_version"`
		IdempotencyKey string `json:"idempotency_key"`
		Rationale      string `json:"rationale,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_propose_verification",
		Description: "Submit an approval-gated verification proposal for a Context Node (agents cannot self-verify).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args proposeVerifArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		nodeID, err := parseUUIDArg(args.NodeID, "node_id")
		if err != nil {
			return nil, nil, err
		}
		if err := r.requireActionCap(actor, spaceID, "verification.propose"); err != nil {
			return nil, nil, err
		}
		nodeStr := nodeID.String()
		bv := args.BaseVersion
		dto, err := r.Proposals.Create(ctx, sa.WorkspaceID, spaceID, actor, proposals.CreateRequest{
			TargetKind:     "verification",
			TargetNodeID:   &nodeStr,
			Operation:      "verify",
			BaseVersion:    &bv,
			IdempotencyKey: args.IdempotencyKey,
			Payload:        map[string]any{},
			Rationale:      args.Rationale,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// --- 3 Proposal Inspection & Control Tools (creator-only for MCP agents) ---

	// 8. referenzo_list_proposals
	type listProposalsArgs struct {
		SpaceID string `json:"space_id"`
		Status  string `json:"status,omitempty"`
		Limit   int    `json:"limit,omitempty"`
		Offset  int    `json:"offset,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_list_proposals",
		Description: "List proposals created by the authenticated agent in a Context Space (paginated, status-filtered, deterministic order; cannot approve or reject).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args listProposalsArgs) (*mcp.CallToolResult, *proposals.PageDTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		page, err := r.Proposals.List(ctx, sa.WorkspaceID, spaceID, proposals.ListQuery{
			Status: strings.TrimSpace(args.Status),
			Limit:  clampLimit(args.Limit),
			Offset: args.Offset,
		}, actor)
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(page)
	})

	// 9. referenzo_get_proposal
	type getProposalArgs struct {
		SpaceID    string `json:"space_id"`
		ProposalID string `json:"proposal_id"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_get_proposal",
		Description: "Retrieve details and status of a proposal created by the authenticated agent.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args getProposalArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		proposalID, err := parseUUIDArg(args.ProposalID, "proposal_id")
		if err != nil {
			return nil, nil, err
		}
		dto, err := r.Proposals.Get(ctx, sa.WorkspaceID, spaceID, proposalID, actor)
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 10. referenzo_cancel_proposal
	type cancelProposalArgs struct {
		SpaceID    string `json:"space_id"`
		ProposalID string `json:"proposal_id"`
		Reason     string `json:"reason,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_cancel_proposal",
		Description: "Cancel a pending proposal created by the authenticated agent.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args cancelProposalArgs) (*mcp.CallToolResult, *proposals.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		proposalID, err := parseUUIDArg(args.ProposalID, "proposal_id")
		if err != nil {
			return nil, nil, err
		}
		dto, err := r.Proposals.Cancel(ctx, sa.WorkspaceID, spaceID, proposalID, actor, args.Reason)
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})
}
