package mcpagents

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"referenzo/backend/assets"
	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/modules/workspaces"
	secauthz "referenzo/backend/internal/security/authorization"
	"referenzo/backend/internal/shared"
)

type McpAgentServiceInterface interface {
	Register(ctx context.Context, workspaceID, actorID uuid.UUID, req CreateAgentRequest) (*AgentWithSecretDTO, error)
	List(ctx context.Context, workspaceID, actorID uuid.UUID) ([]AgentDTO, error)
	RotateCredential(ctx context.Context, workspaceID, agentID, actorID uuid.UUID) (*AgentWithSecretDTO, error)
	Revoke(ctx context.Context, workspaceID, agentID, actorID uuid.UUID) error
	UpdatePermissions(ctx context.Context, workspaceID, agentID, actorID uuid.UUID, scopes []string) (*AgentDTO, error)
	AuthenticateSecret(ctx context.Context, rawSecret string) (*McpAgent, []string, error)
	ListCatalog(ctx context.Context) ([]AgentCatalogDTO, error)
	GetCatalogIcon(ctx context.Context, slug string) ([]byte, error)
	ListAgentConnections(ctx context.Context, workspaceID, agentID, actorID uuid.UUID, limit int) ([]AgentConnectionDTO, error)
	ListActivity(ctx context.Context, workspaceID uuid.UUID, forcedAgentID *uuid.UUID, actorID uuid.UUID, params ObservatoryQueryParams) (*ActivityPageDTO, error)
	GetActivityEvent(ctx context.Context, workspaceID, agentID, eventID, actorID uuid.UUID) (*ActivityEventDTO, error)
	GetAgentSummary(ctx context.Context, workspaceID, agentID, actorID uuid.UUID) (*AgentSummaryDTO, error)
	GetObservatorySummary(ctx context.Context, workspaceID, actorID uuid.UUID, rawSpaceID string) (*ObservatorySummaryDTO, error)
	AuthorizeWorkspaceStream(ctx context.Context, workspaceID, actorID uuid.UUID) error
	ReplayEventsAfter(ctx context.Context, workspaceID, lastEventID uuid.UUID) ([]AgentEvent, error)
}

type McpAgentService struct {
	Repository McpAgentRepositoryInterface          `di.inject:"mcp_agents.repository"`
	Users      identity.IdentityRepositoryInterface `di.inject:"identity.repository"`
	Workspaces workspaces.WorkspaceServiceInterface `di.inject:"workspaces.service"`
	Authz      secauthz.ServiceInterface            `di.inject:"security.authorization_service"`
	Events     EventPublisher                       `di.inject:"mcp_agents.events"`

	evictorMu      sync.RWMutex
	sessionEvictor func(sessionID string, connectionID uuid.UUID)
}

// SetSessionEvictor attaches the protocol server eviction callback used on revocation.
func (s *McpAgentService) SetSessionEvictor(fn func(sessionID string, connectionID uuid.UUID)) {
	s.evictorMu.Lock()
	s.sessionEvictor = fn
	s.evictorMu.Unlock()
}

func (s *McpAgentService) evictSession(sessionID string, connectionID uuid.UUID) {
	s.evictorMu.RLock()
	fn := s.sessionEvictor
	s.evictorMu.RUnlock()
	if fn != nil {
		fn(sessionID, connectionID)
	}
}

func (s *McpAgentService) authorizeHuman(ctx context.Context, workspaceID, actorID uuid.UUID, capability secauthz.Capability) error {
	actor, err := s.Workspaces.ResolveHumanActor(ctx, workspaceID, actorID)
	if err != nil {
		return err
	}
	return s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID}, capability)
}

const defaultCredentialTTL = 90 * 24 * time.Hour

var allowedMcpScopes = map[string]struct{}{
	// Bundles
	"context:read":  {},
	"context:write": {},
	"nodes:inspect": {},
	"nodes:write":   {},
	"assets:read":   {},
	// Fine-grained canonical capabilities (authoritative mapping in security/authorization)
	"context_space.read":     {},
	"directive.read":         {},
	"context.retrieve":       {},
	"canvas.read":            {},
	"relationship.read":      {},
	"asset.read":             {},
	"provenance.read":        {},
	"verification.read":      {},
	"retrieval.explain.read": {},
	"proposal.create":        {},
	"proposal.read":          {},
	"proposal.cancel":        {},
	// Transport invocation
	"mcp:invoke": {},
}

func validateAndBuildPermissions(agentID uuid.UUID, scopes []string, now time.Time) ([]McpPermission, []string, error) {
	seen := make(map[string]struct{}, len(scopes))
	perms := make([]McpPermission, 0, len(scopes))
	cleanScopes := make([]string, 0, len(scopes))
	for _, raw := range scopes {
		scope := strings.TrimSpace(raw)
		if scope == "" {
			continue
		}
		if _, ok := allowedMcpScopes[scope]; !ok {
			return nil, nil, shared.NewValidationError("Unsupported MCP scope: "+scope, nil)
		}
		if _, exists := seen[scope]; exists {
			continue
		}
		seen[scope] = struct{}{}
		cleanScopes = append(cleanScopes, scope)
		perms = append(perms, McpPermission{
			ID:        shared.NewID(),
			AgentID:   agentID,
			Scope:     scope,
			Allowed:   true,
			UpdatedAt: now,
		})
	}
	return perms, cleanScopes, nil
}

func (s *McpAgentService) Register(ctx context.Context, workspaceID, actorID uuid.UUID, req CreateAgentRequest) (*AgentWithSecretDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsManage); err != nil {
		return nil, err
	}

	rawToken, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	secret := "rfz_mcp_" + rawToken
	prefix := secret[:14]

	now := time.Now().UTC()
	agentID := shared.NewID()

	category := strings.TrimSpace(req.Category)
	if category == "" {
		category = "coding_harness"
	}
	symbol := strings.TrimSpace(req.SymbolKey)
	if symbol == "" {
		symbol = "orbit"
	}
	color := strings.TrimSpace(req.AccentColor)
	if color == "" {
		color = "#3B82F6"
	}
	animated := true
	if req.Animated != nil {
		animated = *req.Animated
	}

	scopes := req.Scopes
	if len(scopes) == 0 {
		scopes = []string{"context:read", "nodes:inspect"}
	}
	perms, cleanScopes, err := validateAndBuildPermissions(agentID, scopes, now)
	if err != nil {
		return nil, err
	}
	expiresAt := now.Add(defaultCredentialTTL)

	agent := &McpAgent{
		ID:          agentID,
		WorkspaceID: workspaceID,
		OwnerUserID: actorID,
		Name:        strings.TrimSpace(req.Name),
		Description: strings.TrimSpace(req.Description),
		Category:    category,
		Transport:   req.Transport,
		Status:      AgentStatusIdle,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	catalogSlug := strings.TrimSpace(req.CatalogSlug)
	var catalogEntry *McpAgentCatalog
	if catalogSlug != "" {
		entry, err := s.Repository.FindCatalogBySlug(ctx, catalogSlug)
		if err != nil {
			return nil, shared.MapRepoError(err, ErrCatalogNotFound, "MCP agent catalog entry not found")
		}
		catalogEntry = entry
	}

	profile := &McpAgentProfile{
		AgentID:     agentID,
		CatalogSlug: catalogSlug,
		AvatarURL:   strings.TrimSpace(req.AvatarURL),
		SymbolKey:   symbol,
		AccentColor: color,
		Animated:    animated,
		UpdatedAt:   now,
	}
	cred := &McpCredential{
		ID:         shared.NewID(),
		AgentID:    agentID,
		KeyPrefix:  prefix,
		SecretHash: shared.HashToken(secret),
		ExpiresAt:  &expiresAt,
		CreatedAt:  now,
	}
	evt := &McpConnectionEvent{
		ID:        shared.NewID(),
		AgentID:   agentID,
		ActorID:   actorID,
		EventType: "agent_registered",
		Detail:    string(req.Transport),
		CreatedAt: now,
	}

	if err := s.Repository.CreateAgent(ctx, agent, profile, cred, perms, evt); err != nil {
		return nil, shared.NewInternalError(err)
	}

	dto := buildAgentDTO(agent, profile, catalogEntry, cleanScopes, cred)
	return &AgentWithSecretDTO{Agent: dto, Secret: secret}, nil
}

func (s *McpAgentService) List(ctx context.Context, workspaceID, actorID uuid.UUID) ([]AgentDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsRead); err != nil {
		return nil, err
	}

	agents, err := s.Repository.ListByWorkspace(ctx, workspaceID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	if len(agents) == 0 {
		return []AgentDTO{}, nil
	}

	agentIDs := make([]string, len(agents))
	for i := range agents {
		agentIDs[i] = agents[i].ID.String()
	}

	profiles, err := s.Repository.FindProfilesByAgentIDs(ctx, agentIDs)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	permsMap, err := s.Repository.ListPermissionsByAgentIDs(ctx, agentIDs)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	credsMap, err := s.Repository.ListActiveCredentialsByAgentIDs(ctx, agentIDs)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	connStats, err := s.Repository.ListConnectionStatsByAgentIDs(ctx, workspaceID, agentIDs)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	slugs := make([]string, 0, len(profiles))
	seenSlugs := make(map[string]struct{}, len(profiles))
	for _, prof := range profiles {
		if prof.CatalogSlug == "" {
			continue
		}
		if _, ok := seenSlugs[prof.CatalogSlug]; ok {
			continue
		}
		seenSlugs[prof.CatalogSlug] = struct{}{}
		slugs = append(slugs, prof.CatalogSlug)
	}
	catalogMap, err := s.Repository.FindCatalogBySlugs(ctx, slugs)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	out := make([]AgentDTO, 0, len(agents))
	for i := range agents {
		id := agents[i].ID.String()
		var profPtr *McpAgentProfile
		var catPtr *McpAgentCatalog
		if prof, ok := profiles[id]; ok {
			profPtr = &prof
			if prof.CatalogSlug != "" {
				if cat, ok := catalogMap[prof.CatalogSlug]; ok {
					catPtr = &cat
				}
			}
		}
		var credPtr *McpCredential
		if cr, ok := credsMap[id]; ok {
			credPtr = &cr
		}
		dto := buildAgentDTO(&agents[i], profPtr, catPtr, permsMap[id], credPtr)
		if st, ok := connStats[id]; ok {
			dto.ActiveConnections = st.ActiveCount
			dto.Connected = st.ActiveCount > 0
			dto.LastActivityAt = st.LastActivityAt
			dto.LatestClientName = st.LatestClientName
			dto.LatestClientVersion = st.LatestClientVersion
		}
		out = append(out, dto)
	}
	return out, nil
}

func (s *McpAgentService) RotateCredential(ctx context.Context, workspaceID, agentID, actorID uuid.UUID) (*AgentWithSecretDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapCredentialsManage); err != nil {
		return nil, err
	}

	agent, err := s.Repository.FindByID(ctx, workspaceID, agentID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrAgentNotFound, "MCP agent not found")
	}
	if agent.Status == AgentStatusRevoked {
		return nil, shared.NewBadRequestError("Cannot rotate credentials for a revoked agent")
	}

	rawToken, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	secret := "rfz_mcp_" + rawToken
	now := time.Now().UTC()
	expiresAt := now.Add(defaultCredentialTTL)

	next := &McpCredential{
		ID:         shared.NewID(),
		AgentID:    agentID,
		KeyPrefix:  secret[:14],
		SecretHash: shared.HashToken(secret),
		ExpiresAt:  &expiresAt,
		CreatedAt:  now,
	}
	evt := &McpConnectionEvent{
		ID:        shared.NewID(),
		AgentID:   agentID,
		ActorID:   actorID,
		EventType: "credential_rotated",
		CreatedAt: now,
	}

	if err := s.Repository.RotateCredential(ctx, agentID, next, evt, now); err != nil {
		return nil, shared.NewInternalError(err)
	}

	dto, err := s.hydrateAgentDTO(ctx, agent)
	if err != nil {
		return nil, err
	}
	return &AgentWithSecretDTO{
		Agent:  dto,
		Secret: secret,
	}, nil
}

func (s *McpAgentService) Revoke(ctx context.Context, workspaceID, agentID, actorID uuid.UUID) error {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsManage); err != nil {
		return err
	}
	if _, err := s.Repository.FindByID(ctx, workspaceID, agentID); err != nil {
		return shared.MapRepoError(err, ErrAgentNotFound, "MCP agent not found")
	}

	now := time.Now().UTC()
	evt := &McpConnectionEvent{
		ID:        shared.NewID(),
		AgentID:   agentID,
		ActorID:   actorID,
		EventType: "agent_revoked",
		CreatedAt: now,
	}
	closedConns, err := s.Repository.RevokeAgent(ctx, agentID, evt, now)
	if err != nil {
		return shared.NewInternalError(err)
	}
	for i := range closedConns {
		conn := closedConns[i]
		s.evictSession(conn.SessionID, conn.ID)
		if s.Events != nil {
			s.Events.Publish(AgentEvent{
				Type:         "connection.closed",
				Timestamp:    now,
				ConnectionID: conn.ID.String(),
				SessionID:    conn.SessionID,
				AgentID:      conn.AgentID.String(),
				WorkspaceID:  conn.WorkspaceID.String(),
				OwnerUserID:  conn.OwnerUserID.String(),
				ErrorMessage: "agent revoked",
			})
		}
	}
	return nil
}

func (s *McpAgentService) UpdatePermissions(ctx context.Context, workspaceID, agentID, actorID uuid.UUID, scopes []string) (*AgentDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapPermissionsManage); err != nil {
		return nil, err
	}
	agent, err := s.Repository.FindByID(ctx, workspaceID, agentID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrAgentNotFound, "MCP agent not found")
	}
	if agent.Status == AgentStatusRevoked {
		return nil, shared.NewBadRequestError("Cannot update permissions for a revoked agent")
	}

	now := time.Now().UTC()
	perms, cleanScopes, err := validateAndBuildPermissions(agentID, scopes, now)
	if err != nil {
		return nil, err
	}
	evt := &McpConnectionEvent{
		ID:        shared.NewID(),
		AgentID:   agentID,
		ActorID:   actorID,
		EventType: "permissions_updated",
		Detail:    strings.Join(cleanScopes, ","),
		CreatedAt: now,
	}

	if err := s.Repository.ReplacePermissions(ctx, agentID, perms, evt); err != nil {
		return nil, shared.NewInternalError(err)
	}
	dto, err := s.hydrateAgentDTO(ctx, agent)
	if err != nil {
		return nil, err
	}
	return &dto, nil
}

func (s *McpAgentService) AuthenticateSecret(ctx context.Context, rawSecret string) (*McpAgent, []string, error) {
	cred, agent, err := s.Repository.FindCredentialByHash(ctx, shared.HashToken(rawSecret))
	if err != nil {
		return nil, nil, shared.NewUnauthorizedError("Invalid MCP agent credential")
	}
	now := time.Now().UTC()
	if cred.RevokedAt != nil || (cred.ExpiresAt != nil && now.After(*cred.ExpiresAt)) || agent.Status == AgentStatusRevoked {
		return nil, nil, shared.NewUnauthorizedError("MCP agent credential revoked or expired")
	}
	// Fail closed if owner status cannot be validated or owner is no longer active.
	if s.Users == nil {
		return nil, nil, shared.NewUnauthorizedError("MCP agent owner verification unavailable")
	}
	owner, err := s.Users.FindUserByID(ctx, agent.OwnerUserID)
	if err != nil {
		return nil, nil, shared.NewUnauthorizedError("MCP agent owner unavailable")
	}
	if owner == nil || owner.Status != identity.StatusActive || owner.DeletedAt != nil {
		return nil, nil, shared.NewUnauthorizedError("MCP agent owner is not active")
	}
	perms, err := s.Repository.ListPermissions(ctx, agent.ID)
	if err != nil {
		return nil, nil, shared.NewInternalError(err)
	}
	scopes := make([]string, 0, len(perms))
	for _, p := range perms {
		scopes = append(scopes, p.Scope)
	}
	return agent, scopes, nil
}

func (s *McpAgentService) ListCatalog(ctx context.Context) ([]AgentCatalogDTO, error) {
	items, err := s.Repository.ListCatalog(ctx)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]AgentCatalogDTO, 0, len(items))
	for _, item := range items {
		out = append(out, AgentCatalogDTO{
			Slug:          item.Slug,
			CanonicalName: item.CanonicalName,
			Vendor:        item.Vendor,
			AgentType:     item.AgentType,
			IconURL:       item.IconURL,
			IconSource:    item.IconSource,
			IconLicense:   item.IconLicense,
			WebsiteURL:    item.WebsiteURL,
		})
	}
	return out, nil
}

func (s *McpAgentService) GetCatalogIcon(ctx context.Context, slug string) ([]byte, error) {
	entry, err := s.Repository.FindCatalogBySlug(ctx, strings.TrimSpace(slug))
	if err != nil {
		return nil, shared.MapRepoError(err, ErrCatalogNotFound, "MCP agent catalog icon not found")
	}
	data, err := assets.ReadAgentIcon(entry.IconFile)
	if err != nil {
		return nil, shared.NewNotFoundError("MCP agent catalog icon asset not found")
	}
	return data, nil
}

func (s *McpAgentService) hydrateAgentDTO(ctx context.Context, agent *McpAgent) (AgentDTO, error) {
	profile, err := s.Repository.FindProfile(ctx, agent.ID)
	if err != nil {
		return AgentDTO{}, shared.NewInternalError(err)
	}
	var catalogEntry *McpAgentCatalog
	if profile != nil && profile.CatalogSlug != "" {
		entry, err := s.Repository.FindCatalogBySlug(ctx, profile.CatalogSlug)
		if err == nil {
			catalogEntry = entry
		} else if err != ErrCatalogNotFound {
			return AgentDTO{}, shared.NewInternalError(err)
		}
	}
	perms, err := s.Repository.ListPermissions(ctx, agent.ID)
	if err != nil {
		return AgentDTO{}, shared.NewInternalError(err)
	}
	cred, err := s.Repository.FindActiveCredential(ctx, agent.ID)
	if err != nil && err != ErrCredentialNotFound {
		return AgentDTO{}, shared.NewInternalError(err)
	}

	scopes := make([]string, 0, len(perms))
	for _, p := range perms {
		scopes = append(scopes, p.Scope)
	}
	return buildAgentDTO(agent, profile, catalogEntry, scopes, cred), nil
}

func buildAgentDTO(agent *McpAgent, profile *McpAgentProfile, catalog *McpAgentCatalog, scopes []string, cred *McpCredential) AgentDTO {
	dto := AgentDTO{
		ID:              agent.ID.String(),
		WorkspaceID:     agent.WorkspaceID.String(),
		OwnerUserID:     agent.OwnerUserID.String(),
		Name:            agent.Name,
		Description:     agent.Description,
		Category:        agent.Category,
		Transport:       agent.Transport,
		Status:          agent.Status,
		Scopes:          scopes,
		LastConnectedAt: agent.LastConnectedAt,
		CreatedAt:       agent.CreatedAt,
	}
	if profile != nil {
		dto.CatalogSlug = profile.CatalogSlug
		dto.AvatarURL = profile.AvatarURL
		dto.SymbolKey = profile.SymbolKey
		dto.AccentColor = profile.AccentColor
		dto.Animated = profile.Animated
	}
	if catalog != nil {
		dto.CanonicalName = catalog.CanonicalName
		dto.Vendor = catalog.Vendor
		dto.IconURL = catalog.IconURL
		dto.IconSource = catalog.IconSource
	}
	if cred != nil && cred.RevokedAt == nil {
		dto.KeyPrefix = cred.KeyPrefix
		dto.CredentialValid = true
	}
	return dto
}
