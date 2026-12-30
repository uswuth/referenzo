package mcptools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func actorFromSession(sa mcpagents.SessionActor) secid.Actor {
	return secid.Actor{
		ID:           sa.AgentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  sa.WorkspaceID,
		CredentialOK: true,
		Capabilities: secauthz.CapabilitiesFromMcpScopes(sa.Scopes),
	}
}

func parseUUIDArg(raw, field string) (uuid.UUID, error) {
	id, err := uuid.Parse(strings.TrimSpace(raw))
	if err != nil {
		return uuid.Nil, fmt.Errorf("VALIDATION_ERROR: invalid %s", field)
	}
	return id, nil
}

func clampLimit(limit int) int {
	if limit <= 0 {
		return 50
	}
	if limit > 100 {
		return 100
	}
	return limit
}

// markVerifiedSpace records a server-verified, authorized Context Space ID for
// Observatory Step 2 telemetry. Only called after Workspace ownership, tool
// authorization, and resource resolution have all succeeded.
func markVerifiedSpace(ctx context.Context, spaceID uuid.UUID) error {
	if err := mcpagents.SetVerifiedContextSpace(ctx, spaceID); err != nil {
		return fmt.Errorf("INTERNAL_ERROR: %s", err.Error())
	}
	return nil
}

func mapMCPToolError(err error) error {
	if err == nil {
		return nil
	}
	var appErr *shared.AppError
	if errors.As(err, &appErr) {
		msg := mcpagents.SanitizeErrorMessage(appErr.Message)
		switch appErr.Code {
		case shared.CodeUnauthorized:
			return fmt.Errorf("UNAUTHORIZED: %s", msg)
		case shared.CodeForbidden:
			return mcpagents.ErrPermissionDenied("PERMISSION_DENIED: " + msg)
		case shared.CodeNotFound:
			return fmt.Errorf("NOT_FOUND: %s", msg)
		case shared.CodeValidationError, shared.CodeBadRequest:
			return fmt.Errorf("VALIDATION_ERROR: %s", msg)
		case shared.CodeConflict:
			lower := strings.ToLower(msg)
			switch {
			case strings.Contains(lower, "archived"):
				return fmt.Errorf("ARCHIVED: %s", msg)
			case strings.Contains(lower, "base_version"), strings.Contains(lower, "version"):
				return fmt.Errorf("VERSION_CONFLICT: %s", msg)
			case strings.Contains(lower, "expired"):
				return fmt.Errorf("PROPOSAL_EXPIRED: %s", msg)
			default:
				return fmt.Errorf("CONFLICT: %s", msg)
			}
		case shared.CodeTooManyRequests:
			return fmt.Errorf("RATE_LIMITED: %s", msg)
		default:
			return fmt.Errorf("INTERNAL_ERROR: %s", msg)
		}
	}
	return fmt.Errorf("INTERNAL_ERROR: %s", mcpagents.SanitizeErrorMessage(err.Error()))
}

func jsonToolResult[T any](out T) (*mcp.CallToolResult, T, error) {
	body, err := json.Marshal(out)
	if err != nil {
		return nil, out, fmt.Errorf("INTERNAL_ERROR: failed to encode response")
	}
	return &mcp.CallToolResult{
		Content: []mcp.Content{
			&mcp.TextContent{Text: string(body)},
		},
	}, out, nil
}
