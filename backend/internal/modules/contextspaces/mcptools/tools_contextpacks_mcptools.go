package mcptools

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
)

func (r *Registrar) registerContextPackTools(server *mcp.Server, sa mcpagents.SessionActor) {
	if r.ContextPacks == nil {
		return
	}
	actor := actorFromSession(sa)

	// referenzo_list_context_packs
	type listContextPacksArgs struct {
		SpaceID string `json:"space_id"`
		Limit   int    `json:"limit,omitempty"`
		Offset  int    `json:"offset,omitempty"`
	}
	type listContextPacksOut struct {
		Items []contextpacks.AgentPackSummaryDTO `json:"items"`
		Total int                                `json:"total"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_list_context_packs",
		Description: "List active Context Packs in a Context Space that the authenticated agent is authorized to access. Packs that are archived or empty after authorization filtering are omitted.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args listContextPacksArgs) (*mcp.CallToolResult, listContextPacksOut, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, listContextPacksOut{}, err
		}
		items, total, err := r.ContextPacks.ListAuthorizedPacks(ctx, sa.WorkspaceID, spaceID, actor, clampLimit(args.Limit), args.Offset)
		if err != nil {
			return nil, listContextPacksOut{}, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, listContextPacksOut{}, err
		}
		return jsonToolResult(listContextPacksOut{Items: items, Total: total})
	})

	// referenzo_get_context_pack
	type getContextPackArgs struct {
		SpaceID         string `json:"space_id"`
		PackID          string `json:"pack_id,omitempty"`
		PackKey         string `json:"pack_key,omitempty"`
		SnapshotVersion *int64 `json:"snapshot_version,omitempty"`
		IdempotencyKey  string `json:"idempotency_key,omitempty"`
	}
	mcp.AddTool(server, &mcp.Tool{
		Name:        "referenzo_get_context_pack",
		Description: "Retrieve an authorized Agent Delivery Projection of a Context Pack (snapshot or live mode) with cross-field ID filtering, delivery_digest, filtered flag, and completeness_state.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, args getContextPackArgs) (*mcp.CallToolResult, *contextpacks.AgentPackDeliveryDTO, error) {
		spaceID, err := parseUUIDArg(args.SpaceID, "space_id")
		if err != nil {
			return nil, nil, err
		}
		var packIDPtr *uuid.UUID
		if strings.TrimSpace(args.PackID) != "" {
			pid, pErr := parseUUIDArg(args.PackID, "pack_id")
			if pErr != nil {
				return nil, nil, pErr
			}
			packIDPtr = &pid
		}
		packKey := strings.TrimSpace(args.PackKey)
		if packIDPtr == nil && packKey == "" {
			return nil, nil, fmt.Errorf("VALIDATION_ERROR: pack_id or pack_key is required")
		}
		if args.SnapshotVersion != nil && *args.SnapshotVersion <= 0 {
			return nil, nil, fmt.Errorf("VALIDATION_ERROR: snapshot_version must be positive")
		}
		var idemKeyPtr *string
		if k := strings.TrimSpace(args.IdempotencyKey); k != "" {
			idemKeyPtr = &k
		}

		delivery, err := r.ContextPacks.GetPackDelivery(ctx, sa.WorkspaceID, spaceID, actor, contextpacks.GetDeliveryRequest{
			PackID:          packIDPtr,
			PackKey:         packKey,
			SnapshotVersion: args.SnapshotVersion,
			IdempotencyKey:  idemKeyPtr,
		})
		if err != nil {
			return nil, nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, nil, err
		}
		return jsonToolResult(delivery)
	})
}
