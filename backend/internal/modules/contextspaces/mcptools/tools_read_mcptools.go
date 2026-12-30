package mcptools

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/modules/contextspaces/assets"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/provenance"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/contextspaces/verification"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
)

func (r *Registrar) resolveGraphID(ctx context.Context, workspaceID, spaceID uuid.UUID, sa mcpagents.SessionActor) (uuid.UUID, error) {
	spaceDTO, err := r.Spaces.Get(ctx, workspaceID, spaceID, actorFromSession(sa))
	if err != nil {
		return uuid.Nil, err
	}
	return uuid.Parse(spaceDTO.Graph.ID)
}

func (r *Registrar) registerReadTools(server *mcp.Server, sa mcpagents.SessionActor) {
	actor := actorFromSession(sa)

	// 1. referenzo_list_spaces
	type listSpacesArgs struct {
		IncludeArchived bool `json:"include_archived,omitempty"`
		Limit           int  `json:"limit,omitempty"`
		Offset          int  `json:"offset,omitempty"`
	}
	type listSpacesOut struct {
		Items []spaces.DTO `json:"items"`
		Total int          `json:"total"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_list_spaces",
		Description: "List authorized Context Spaces in the authenticated agent's workspace.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args listSpacesArgs) (*mcp.CallToolResult, listSpacesOut, error) {
		items, err := r.Spaces.List(ctx, sa.WorkspaceID, actor, args.IncludeArchived)
		if err != nil {
			return nil, listSpacesOut{}, mapMCPToolError(err)
		}
		total := len(items)
		limit := clampLimit(args.Limit)
		offset := args.Offset
		if offset < 0 {
			offset = 0
		}
		if offset >= total {
			items = []spaces.DTO{}
		} else {
			end := offset + limit
			if end > total {
				end = total
			}
			items = items[offset:end]
		}
		return jsonToolResult(listSpacesOut{Items: items, Total: total})
	})

	// 2. referenzo_list_directives
	type listDirectivesArgs struct {
		SpaceID         string `json:"space_id"`
		IncludeArchived bool   `json:"include_archived,omitempty"`
		Limit           int    `json:"limit,omitempty"`
		Offset          int    `json:"offset,omitempty"`
	}
	type listDirectivesOut struct {
		Items []directives.DTO `json:"items"`
		Total int              `json:"total"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_list_directives",
		Description: "List authorized Directives and their Master Nodes within a Context Space.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args listDirectivesArgs) (*mcp.CallToolResult, listDirectivesOut, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, listDirectivesOut{}, err
		}
		items, err := r.Directives.List(ctx, sa.WorkspaceID, spaceID, actor, args.IncludeArchived)
		if err != nil {
			return nil, listDirectivesOut{}, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, listDirectivesOut{}, err
		}
		total := len(items)
		limit := clampLimit(args.Limit)
		offset := args.Offset
		if offset < 0 {
			offset = 0
		}
		if offset >= total {
			items = []directives.DTO{}
		} else {
			end := offset + limit
			if end > total {
				end = total
			}
			items = items[offset:end]
		}
		return jsonToolResult(listDirectivesOut{Items: items, Total: total})
	})

	// 3. referenzo_retrieve_context
	type mcpEntryPointArg struct {
		Kind string `json:"kind"`
		ID   string `json:"id,omitempty"`
		Slug string `json:"slug,omitempty"`
	}
	type mcpTraversalArg struct {
		IncludeDescendants bool     `json:"include_descendants,omitempty"`
		MaxDepth           int      `json:"max_depth,omitempty"`
		RelationshipTypes  []string `json:"relationship_types,omitempty"`
		MaxHops            int      `json:"max_hops,omitempty"`
	}
	type retrieveArgs struct {
		SpaceID           string           `json:"space_id"`
		EntryPoint        mcpEntryPointArg `json:"entry_point"`
		Task              string           `json:"task,omitempty"`
		TaskRef           string           `json:"task_ref,omitempty"`
		IncludeRefs       []string         `json:"include_refs,omitempty"`
		Traversal         *mcpTraversalArg `json:"traversal,omitempty"`
		IncludeDeprecated bool             `json:"include_deprecated,omitempty"`
		TokenBudget       int              `json:"token_budget,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_retrieve_context",
		Description: "Execute authorization-first, snapshot-consistent context retrieval with mandatory constraints, conflicts, budget reporting, and explanations.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args retrieveArgs) (*mcp.CallToolResult, *retrieval.RetrieveResponseDTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		var trav retrieval.TraversalSpec
		if args.Traversal != nil {
			trav = retrieval.TraversalSpec{
				IncludeDescendants: args.Traversal.IncludeDescendants,
				MaxDepth:           args.Traversal.MaxDepth,
				RelationshipTypes:  args.Traversal.RelationshipTypes,
				MaxHops:            args.Traversal.MaxHops,
			}
		}
		resp, err := r.Retrieval.Retrieve(ctx, sa.WorkspaceID, spaceID, actor, retrieval.RetrieveRequest{
			EntryPoint: retrieval.EntryPointSpec{
				Kind: args.EntryPoint.Kind,
				ID:   args.EntryPoint.ID,
				Slug: args.EntryPoint.Slug,
			},
			Task:              args.Task,
			TaskRef:           args.TaskRef,
			IncludeRefs:       args.IncludeRefs,
			Traversal:         trav,
			IncludeDeprecated: args.IncludeDeprecated,
			TokenBudget:       args.TokenBudget,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(resp)
	})

	// 4. referenzo_get_node
	type getNodeArgs struct {
		SpaceID          string `json:"space_id"`
		NodeID           string `json:"node_id"`
		IncludeAncestors bool   `json:"include_ancestors,omitempty"`
		IncludeRevisions bool   `json:"include_revisions,omitempty"`
	}
	type getNodeOut struct {
		Node      *nodes.DTO          `json:"node"`
		Ancestors []nodes.DTO         `json:"ancestors,omitempty"`
		Revisions []nodes.RevisionDTO `json:"revisions,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_get_node",
		Description: "Fetch a single authorized Context Node with its canonical content_doc, version, and optional ancestors or revisions.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args getNodeArgs) (*mcp.CallToolResult, getNodeOut, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, getNodeOut{}, err
		}
		nodeID, err := parseUUIDArg(args.NodeID, "node_id")
		if err != nil {
			return nil, getNodeOut{}, err
		}
		graphID, err := r.resolveGraphID(ctx, sa.WorkspaceID, spaceID, sa)
		if err != nil {
			return nil, getNodeOut{}, mapMCPToolError(err)
		}
		n, err := r.Nodes.Get(ctx, sa.WorkspaceID, spaceID, graphID, nodeID, actor)
		if err != nil {
			return nil, getNodeOut{}, mapMCPToolError(err)
		}
		out := getNodeOut{Node: n}
		if args.IncludeAncestors {
			anc, aErr := r.Nodes.GetAncestors(ctx, sa.WorkspaceID, spaceID, graphID, nodeID, actor)
			if aErr != nil {
				return nil, getNodeOut{}, mapMCPToolError(aErr)
			}
			out.Ancestors = anc
		}
		if args.IncludeRevisions {
			revs, rErr := r.Nodes.ListRevisions(ctx, sa.WorkspaceID, spaceID, graphID, nodeID, actor)
			if rErr != nil {
				return nil, getNodeOut{}, mapMCPToolError(rErr)
			}
			out.Revisions = revs
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, getNodeOut{}, err
		}
		return jsonToolResult(out)
	})

	// 5. referenzo_list_nodes
	type listNodesArgs struct {
		SpaceID   string `json:"space_id"`
		ParentID  string `json:"parent_id,omitempty"`
		RootsOnly bool   `json:"roots_only,omitempty"`
		NodeType  string `json:"node_type,omitempty"`
		Limit     int    `json:"limit,omitempty"`
		Offset    int    `json:"offset,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_list_nodes",
		Description: "List authorized Context Nodes in a Context Space with filtering and pagination.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args listNodesArgs) (*mcp.CallToolResult, *nodes.PageDTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		var parentID *uuid.UUID
		if strings.TrimSpace(args.ParentID) != "" {
			pid, pErr := parseUUIDArg(args.ParentID, "parent_id")
			if pErr != nil {
				return nil, nil, pErr
			}
			parentID = &pid
		}
		var nodeTypePtr *nodes.NodeType
		if strings.TrimSpace(args.NodeType) != "" {
			nt := nodes.NodeType(strings.TrimSpace(args.NodeType))
			nodeTypePtr = &nt
		}
		graphID, err := r.resolveGraphID(ctx, sa.WorkspaceID, spaceID, sa)
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		page, err := r.Nodes.List(ctx, sa.WorkspaceID, spaceID, graphID, actor, nodes.ListQuery{
			ParentID:  parentID,
			RootsOnly: args.RootsOnly,
			NodeType:  nodeTypePtr,
			Limit:     clampLimit(args.Limit),
			Offset:    args.Offset,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(page)
	})

	// 6. referenzo_list_relationships
	type listRelsArgs struct {
		SpaceID          string `json:"space_id"`
		NodeID           string `json:"node_id,omitempty"`
		RelationshipType string `json:"relationship_type,omitempty"`
		Direction        string `json:"direction,omitempty"`
		Limit            int    `json:"limit,omitempty"`
		Offset           int    `json:"offset,omitempty"`
	}
	type listRelsOut struct {
		Items []relationships.DTO `json:"items"`
		Total int                 `json:"total"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_list_relationships",
		Description: "List typed semantic relationships among authorized nodes within a Context Space graph.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args listRelsArgs) (*mcp.CallToolResult, listRelsOut, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, listRelsOut{}, err
		}
		var nodeIDPtr *uuid.UUID
		if strings.TrimSpace(args.NodeID) != "" {
			id, pErr := parseUUIDArg(args.NodeID, "node_id")
			if pErr != nil {
				return nil, listRelsOut{}, pErr
			}
			nodeIDPtr = &id
		}
		var rtPtr *relationships.RelationshipType
		if strings.TrimSpace(args.RelationshipType) != "" {
			rt := relationships.RelationshipType(strings.TrimSpace(args.RelationshipType))
			rtPtr = &rt
		}
		graphID, err := r.resolveGraphID(ctx, sa.WorkspaceID, spaceID, sa)
		if err != nil {
			return nil, listRelsOut{}, mapMCPToolError(err)
		}
		items, err := r.Relationships.List(ctx, sa.WorkspaceID, spaceID, graphID, actor, nodeIDPtr, rtPtr, args.Direction)
		if err != nil {
			return nil, listRelsOut{}, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, listRelsOut{}, err
		}
		total := len(items)
		limit := clampLimit(args.Limit)
		offset := args.Offset
		if offset < 0 {
			offset = 0
		}
		if offset >= total {
			items = []relationships.DTO{}
		} else {
			end := offset + limit
			if end > total {
				end = total
			}
			items = items[offset:end]
		}
		return jsonToolResult(listRelsOut{Items: items, Total: total})
	})

	// 7. referenzo_get_asset (metadata only — no signed download URLs per Q4)
	type getAssetArgs struct {
		SpaceID string `json:"space_id"`
		AssetID string `json:"asset_id"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_get_asset",
		Description: "Fetch metadata for an authorized asset within a Context Space (metadata only; no download URLs).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args getAssetArgs) (*mcp.CallToolResult, *assets.DTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		assetID, err := parseUUIDArg(args.AssetID, "asset_id")
		if err != nil {
			return nil, nil, err
		}
		dto, err := r.Assets.Get(ctx, sa.WorkspaceID, spaceID, assetID, actor)
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})

	// 8. referenzo_get_provenance
	type getProvArgs struct {
		SpaceID     string `json:"space_id"`
		NodeID      string `json:"node_id"`
		NodeVersion *int64 `json:"node_version,omitempty"`
	}
	type getProvOut struct {
		Items []provenance.DTO `json:"items"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_get_provenance",
		Description: "Inspect revision-specific provenance records for an authorized Context Node.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args getProvArgs) (*mcp.CallToolResult, getProvOut, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, getProvOut{}, err
		}
		nodeID, err := parseUUIDArg(args.NodeID, "node_id")
		if err != nil {
			return nil, getProvOut{}, err
		}
		graphID, err := r.resolveGraphID(ctx, sa.WorkspaceID, spaceID, sa)
		if err != nil {
			return nil, getProvOut{}, mapMCPToolError(err)
		}
		items, err := r.Provenance.List(ctx, sa.WorkspaceID, spaceID, graphID, nodeID, args.NodeVersion, actor)
		if err != nil {
			return nil, getProvOut{}, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, getProvOut{}, err
		}
		return jsonToolResult(getProvOut{Items: items})
	})

	// 9. referenzo_get_verification (uses verification.Service.History)
	type getVerifArgs struct {
		SpaceID string `json:"space_id"`
		NodeID  string `json:"node_id"`
	}
	type getVerifOut struct {
		Items []verification.DTO `json:"items"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_get_verification",
		Description: "Inspect verification state history for an authorized Context Node.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args getVerifArgs) (*mcp.CallToolResult, getVerifOut, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, getVerifOut{}, err
		}
		nodeID, err := parseUUIDArg(args.NodeID, "node_id")
		if err != nil {
			return nil, getVerifOut{}, err
		}
		graphID, err := r.resolveGraphID(ctx, sa.WorkspaceID, spaceID, sa)
		if err != nil {
			return nil, getVerifOut{}, mapMCPToolError(err)
		}
		items, err := r.Verification.History(ctx, sa.WorkspaceID, spaceID, graphID, nodeID, actor)
		if err != nil {
			return nil, getVerifOut{}, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, getVerifOut{}, err
		}
		return jsonToolResult(getVerifOut{Items: items})
	})

	// 10. referenzo_explain_retrieval
	type explainArgs struct {
		SpaceID     string `json:"space_id"`
		RetrievalID string `json:"retrieval_id"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_explain_retrieval",
		Description: "Inspect the recorded decision explanation for a previous retrieval_id (unauthorized node IDs are omitted).",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args explainArgs) (*mcp.CallToolResult, *retrieval.DecisionDetailDTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		retrievalID, err := parseUUIDArg(args.RetrievalID, "retrieval_id")
		if err != nil {
			return nil, nil, err
		}
		dto, err := r.Retrieval.GetDecision(ctx, sa.WorkspaceID, spaceID, retrievalID, actor)
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(dto)
	})
}
