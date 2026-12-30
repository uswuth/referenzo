package mcptools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	mcpagents "referenzo/backend/internal/modules/mcp_agents"
)

func parseResourceSegments(uri string) ([]string, bool) {
	const prefix = "referenzo://spaces/"
	if !strings.HasPrefix(uri, prefix) {
		return nil, false
	}
	rest := strings.TrimPrefix(uri, prefix)
	if rest == "" {
		return nil, false
	}
	return strings.Split(rest, "/"), true
}

func jsonResourceResult(uri string, payload any) (*mcp.ReadResourceResult, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("INTERNAL_ERROR: failed to encode resource")
	}
	return &mcp.ReadResourceResult{
		Contents: []*mcp.ResourceContents{
			{
				URI:      uri,
				MIMEType: "application/json",
				Text:     string(raw),
			},
		},
	}, nil
}

// registerResources registers the 3 canonical read-only MCP Resources.
// Authorization and active status are re-evaluated on every read; versions are
// embedded in every response for client-side cache invalidation.
func (r *Registrar) registerResources(server *mcp.Server, sa mcpagents.SessionActor) {
	actor := actorFromSession(sa)

	// 1. referenzo://spaces/{space_id}/manifest
	server.AddResourceTemplate(&mcp.ResourceTemplate{
		URITemplate: "referenzo://spaces/{space_id}/manifest",
		Name:        "Context Space Manifest",
		Description: "Versioned manifest of a Context Space, its graph version, global context node, and active Directives.",
		MIMEType:    "application/json",
	}, func(ctx context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
		segs, ok := parseResourceSegments(req.Params.URI)
		if !ok || len(segs) != 2 || segs[1] != "manifest" {
			return nil, fmt.Errorf("NOT_FOUND: resource not found")
		}
		spaceID, err := parseUUIDArg(segs[0], "space_id")
		if err != nil {
			return nil, err
		}
		spaceDTO, err := r.Spaces.Get(ctx, sa.WorkspaceID, spaceID, actor)
		if err != nil {
			return nil, mapMCPToolError(err)
		}
		dirs, err := r.Directives.List(ctx, sa.WorkspaceID, spaceID, actor, false)
		if err != nil {
			return nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, err
		}
		return jsonResourceResult(req.Params.URI, map[string]any{
			"space":      spaceDTO,
			"directives": dirs,
		})
	})

	// 2. referenzo://spaces/{space_id}/directives/{slug}
	server.AddResourceTemplate(&mcp.ResourceTemplate{
		URITemplate: "referenzo://spaces/{space_id}/directives/{slug}",
		Name:        "Context Directive",
		Description: "Versioned metadata for an authorized active Directive and its Master Node reference.",
		MIMEType:    "application/json",
	}, func(ctx context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
		segs, ok := parseResourceSegments(req.Params.URI)
		if !ok || len(segs) != 3 || segs[1] != "directives" {
			return nil, fmt.Errorf("NOT_FOUND: resource not found")
		}
		spaceID, err := parseUUIDArg(segs[0], "space_id")
		if err != nil {
			return nil, err
		}
		slug := strings.TrimSpace(segs[2])
		dirs, err := r.Directives.List(ctx, sa.WorkspaceID, spaceID, actor, false)
		if err != nil {
			return nil, mapMCPToolError(err)
		}
		for _, d := range dirs {
			if d.Slug == slug {
				if err := markVerifiedSpace(ctx, spaceID); err != nil {
					return nil, err
				}
				return jsonResourceResult(req.Params.URI, d)
			}
		}
		return nil, fmt.Errorf("NOT_FOUND: directive not found")
	})

	// 3. referenzo://spaces/{space_id}/nodes/{node_id}
	server.AddResourceTemplate(&mcp.ResourceTemplate{
		URITemplate: "referenzo://spaces/{space_id}/nodes/{node_id}",
		Name:        "Context Node",
		Description: "Versioned canonical content_doc, verification state, and metadata for a single authorized Context Node.",
		MIMEType:    "application/json",
	}, func(ctx context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
		segs, ok := parseResourceSegments(req.Params.URI)
		if !ok || len(segs) != 3 || segs[1] != "nodes" {
			return nil, fmt.Errorf("NOT_FOUND: resource not found")
		}
		spaceID, err := parseUUIDArg(segs[0], "space_id")
		if err != nil {
			return nil, err
		}
		nodeID, err := parseUUIDArg(segs[2], "node_id")
		if err != nil {
			return nil, err
		}
		graphID, err := r.resolveGraphID(ctx, sa.WorkspaceID, spaceID, sa)
		if err != nil {
			return nil, mapMCPToolError(err)
		}
		nodeDTO, err := r.Nodes.Get(ctx, sa.WorkspaceID, spaceID, graphID, nodeID, actor)
		if err != nil {
			return nil, mapMCPToolError(err)
		}
		if err := markVerifiedSpace(ctx, spaceID); err != nil {
			return nil, err
		}
		return jsonResourceResult(req.Params.URI, nodeDTO)
	})
}
