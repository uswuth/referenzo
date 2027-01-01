package mcptools

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/modules/contextspaces/pipeline"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
)

func (r *Registrar) registerPipelineTools(server *mcp.Server, sa mcpagents.SessionActor) {
	if r.Pipeline == nil {
		return
	}
	actor := actorFromSession(sa)

	type scopeHintArg struct {
		DirectiveIDs []string `json:"directive_ids,omitempty"`
		NodeIDs      []string `json:"node_ids,omitempty"`
		Tags         []string `json:"tags,omitempty"`
	}
	type assembleTaskContextArgs struct {
		SpaceID                  string        `json:"space_id,omitempty"`
		Task                     string        `json:"task"`
		ScopeHint                *scopeHintArg `json:"scope_hint,omitempty"`
		Profile                  string        `json:"profile,omitempty"`
		TokenBudget              int           `json:"token_budget,omitempty"`
		MaxHops                  int           `json:"max_hops,omitempty"`
		IncludeDeprecated        bool          `json:"include_deprecated,omitempty"`
		AcknowledgeTruncatedDeps bool          `json:"acknowledge_truncated_dependencies,omitempty"`
		IdempotencyKey           string        `json:"idempotency_key,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_assemble_task_context",
		Description: "Discover, assemble, prioritize within token_budget, authorize, and deliver task-aware context inside the authenticated agent's Workspace without requiring a Context Pack ID.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args assembleTaskContextArgs) (*mcp.CallToolResult, *pipeline.PipelineDeliveryDTO, error) {
		var spaceIDPtr *uuid.UUID
		if strings.TrimSpace(args.SpaceID) != "" {
			sid, err := parseUUIDArg(args.SpaceID, "space_id")
			if err != nil {
				return nil, nil, err
			}
			spaceIDPtr = &sid
		}

		var hint *pipeline.ScopeHint
		if args.ScopeHint != nil {
			hint = &pipeline.ScopeHint{
				DirectiveIDs: args.ScopeHint.DirectiveIDs,
				NodeIDs:      args.ScopeHint.NodeIDs,
				Tags:         args.ScopeHint.Tags,
			}
		}

		var idemKeyPtr *string
		if k := strings.TrimSpace(args.IdempotencyKey); k != "" {
			idemKeyPtr = &k
		}

		out, err := r.Pipeline.AssembleTaskContext(ctx, sa.WorkspaceID, actor, pipeline.PipelineRequest{
			SpaceID:                  spaceIDPtr,
			Task:                     args.Task,
			ScopeHint:                hint,
			Profile:                  args.Profile,
			TokenBudget:              args.TokenBudget,
			MaxHops:                  args.MaxHops,
			IncludeDeprecated:        args.IncludeDeprecated,
			AcknowledgeTruncatedDeps: args.AcknowledgeTruncatedDeps,
			IdempotencyKey:           idemKeyPtr,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if verifiedID, pErr := uuid.Parse(out.ContextSpaceID); pErr == nil {
			if err := markVerifiedSpace(ctx, verifiedID); err != nil {
				return nil, nil, err
			}
		}
		return jsonToolResult(out)
	})
}
