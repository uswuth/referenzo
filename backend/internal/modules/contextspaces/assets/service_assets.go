package assets

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	Repository *Repository                `di.inject:"contextspaces.asset_repository"`
	Spaces     spaces.RepositoryInterface `di.inject:"contextspaces.repository"`
	Authz      secauthz.ServiceInterface  `di.inject:"security.authorization_service"`
}

func (s *Service) Create(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapAssetCreate); err != nil {
		return nil, err
	}
	if _, _, err := s.Spaces.FindByID(ctx, workspaceID, spaceID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space not found")
	}
	now := time.Now().UTC()
	a := &ContextAsset{
		ID:             shared.NewID(),
		ContextSpaceID: spaceID,
		StorageKey:     strings.TrimSpace(req.StorageKey),
		FileName:       strings.TrimSpace(req.FileName),
		MimeType:       strings.TrimSpace(req.MimeType),
		ByteSize:       req.ByteSize,
		SHA256Checksum: strings.ToLower(strings.TrimSpace(req.SHA256Checksum)),
		AssetVersion:   1,
		Status:         spaces.StatusActive,
		CreatedBy:      actor.ID,
		CreatedByType:  actor.Type,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := s.Repository.Create(ctx, a); err != nil {
		if errors.Is(err, spaces.ErrArchived) {
			return nil, shared.NewConflictError(err.Error())
		}
		if shared.IsUniqueViolation(err) {
			return nil, shared.NewConflictError("Asset storage_key already exists")
		}
		return nil, shared.NewInternalError(err)
	}
	dto := toDTO(a)
	return &dto, nil
}

func (s *Service) List(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, includeArchived bool) ([]DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapAssetRead); err != nil {
		return nil, err
	}
	items, err := s.Repository.List(ctx, spaceID, includeArchived)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	return out, nil
}

func (s *Service) Get(ctx context.Context, workspaceID, spaceID, assetID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapAssetRead); err != nil {
		return nil, err
	}
	a, err := s.Repository.FindByID(ctx, spaceID, assetID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Asset not found")
	}
	dto := toDTO(a)
	return &dto, nil
}

func (s *Service) ArchiveOrDelete(ctx context.Context, workspaceID, spaceID, assetID uuid.UUID, actor secid.Actor, hard bool) (*DTO, error) {
	capReq := CapAssetArchive
	if hard {
		capReq = CapAssetDelete
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, capReq); err != nil {
		return nil, err
	}
	if hard {
		if err := s.Repository.HardDelete(ctx, spaceID, assetID); err != nil {
			if errors.Is(err, ErrAssetInUse) {
				return nil, shared.NewConflictError(err.Error())
			}
			return nil, shared.MapRepoError(err, ErrNotFound, "Asset not found")
		}
		return nil, nil
	}
	a, err := s.Repository.SetStatus(ctx, spaceID, assetID, spaces.StatusArchived, time.Now().UTC())
	if err != nil {
		if errors.Is(err, spaces.ErrArchived) {
			return nil, shared.NewConflictError(err.Error())
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Asset not found")
	}
	dto := toDTO(a)
	return &dto, nil
}

func (s *Service) Restore(ctx context.Context, workspaceID, spaceID, assetID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapAssetRestore); err != nil {
		return nil, err
	}
	a, err := s.Repository.SetStatus(ctx, spaceID, assetID, spaces.StatusActive, time.Now().UTC())
	if err != nil {
		if errors.Is(err, spaces.ErrArchived) {
			return nil, shared.NewConflictError(err.Error())
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Asset not found")
	}
	dto := toDTO(a)
	return &dto, nil
}
