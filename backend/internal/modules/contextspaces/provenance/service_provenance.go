package provenance

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	Repository *Repository               `di.inject:"contextspaces.provenance_repository"`
	Nodes      nodes.RepositoryInterface `di.inject:"contextspaces.node_repository"`
	Authz      secauthz.ServiceInterface `di.inject:"security.authorization_service"`
}

func (s *Service) Record(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProvenanceRecord); err != nil {
		return nil, err
	}
	if _, err := s.Nodes.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	var srcNodeID *uuid.UUID
	if req.SourceNodeID != nil && strings.TrimSpace(*req.SourceNodeID) != "" {
		parsed, err := uuid.Parse(strings.TrimSpace(*req.SourceNodeID))
		if err != nil {
			return nil, shared.NewBadRequestError("Invalid source_node_id")
		}
		srcNodeID = &parsed
	}
	if req.SourceNodeVersion != nil && srcNodeID == nil {
		return nil, shared.NewBadRequestError("source_node_id is required when source_node_version is provided")
	}
	rec := &ContextProvenanceRecord{
		ID:                shared.NewID(),
		ContextSpaceID:    spaceID,
		NodeID:            nodeID,
		NodeVersion:       req.NodeVersion,
		OriginType:        req.OriginType,
		SourceNodeID:      srcNodeID,
		SourceNodeVersion: req.SourceNodeVersion,
		SourceURI:         strings.TrimSpace(req.SourceURI),
		SourceRef:         strings.TrimSpace(req.SourceRef),
		SourceHash:        strings.TrimSpace(req.SourceHash),
		Note:              strings.TrimSpace(req.Note),
		ActorID:           actor.ID,
		ActorType:         actor.Type,
		CreatedAt:         time.Now().UTC(),
	}
	if err := s.Repository.Record(ctx, rec); err != nil {
		return nil, shared.NewBadRequestError("Invalid provenance target or source revision reference")
	}
	dto := toDTO(rec)
	return &dto, nil
}

func (s *Service) List(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, version *int64, actor secid.Actor) ([]DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProvenanceRead); err != nil {
		return nil, err
	}
	if _, err := s.Nodes.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	items, err := s.Repository.ListByNode(ctx, spaceID, nodeID, version)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	return out, nil
}
