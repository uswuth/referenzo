package contextpacks

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/assets"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/receipts"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

const (
	CapPackRead  secauthz.Capability = retrieval.CapContextRetrieve
	CapPackWrite secauthz.Capability = "canvas.node.update"
)

type Service struct {
	DB         *gorm.DB                  `di.inject:"platform.database"`
	Repository *Repository               `di.inject:"contextspaces.pack_repository"`
	Authz      secauthz.ServiceInterface `di.inject:"security.authorization_service"`
	Receipts   receipts.ReceiptWriter    `di.inject:"contextspaces.receipt_writer"`
}

// --- Request & Response DTOs ---

type PreviewRequest struct {
	Recipe                         Recipe `json:"recipe" validate:"required"`
	AcknowledgeTruncatedDeps       bool   `json:"acknowledge_truncated_dependencies"`
}

type PreviewResponse struct {
	ContextSpaceID          string                 `json:"context_space_id"`
	GraphID                 string                 `json:"graph_id"`
	GraphVersion            int64                  `json:"graph_version"`
	SpaceVersion            int64                  `json:"space_version"`
	CompletenessState       CompletenessState      `json:"completeness_state"`
	CanonicalSnapshotDigest string                 `json:"canonical_snapshot_digest"`
	TokenEstimate           TokenEstimateDTO       `json:"token_estimate"`
	Payload                 CanonicalPayload       `json:"payload"`
	OptionalCandidates      []OptionalCandidateDTO `json:"optional_candidates"`
	TruncatedFrontiers      []TruncatedFrontierDTO `json:"truncated_frontiers,omitempty"`
}

type CreatePackRequest struct {
	PackKey                  string   `json:"pack_key" validate:"required,min=3,max=80"`
	Name                     string   `json:"name" validate:"required,min=1,max=160"`
	Description              string   `json:"description" validate:"max=1000"`
	Mode                     PackMode `json:"mode" validate:"omitempty,oneof=snapshot live"`
	Recipe                   Recipe   `json:"recipe" validate:"required"`
	SaveInitialSnapshot      *bool    `json:"save_initial_snapshot"`
	AcknowledgeTruncatedDeps bool     `json:"acknowledge_truncated_dependencies"`
}

type SaveSnapshotRequest struct {
	AcknowledgeTruncatedDeps bool `json:"acknowledge_truncated_dependencies"`
}

type UpdatePackRequest struct {
	BaseConfigVersion int64     `json:"base_config_version" validate:"required,min=1"`
	Name              *string   `json:"name" validate:"omitempty,min=1,max=160"`
	Description       *string   `json:"description" validate:"omitempty,max=1000"`
	Mode              *PackMode `json:"mode" validate:"omitempty,oneof=snapshot live"`
	Recipe            *Recipe   `json:"recipe"`
}

type StalenessDTO struct {
	IsStale                  bool     `json:"is_stale"`
	DriftedNodeCount         int      `json:"drifted_node_count"`
	DriftedRelationshipCount int      `json:"drifted_relationship_count"`
	DriftedAssetCount        int      `json:"drifted_asset_count"`
	DriftedDirectiveCount    int      `json:"drifted_directive_count"`
	GraphVersionChanged      bool     `json:"graph_version_changed"`
	SavedGraphVersion        int64    `json:"saved_graph_version"`
	CurrentGraphVersion      int64    `json:"current_graph_version"`
	DriftedNodeIDs           []string `json:"drifted_node_ids,omitempty"`
	DriftedRelationshipIDs   []string `json:"drifted_relationship_ids,omitempty"`
	DriftedAssetIDs          []string `json:"drifted_asset_ids,omitempty"`
	DriftedDirectiveIDs      []string `json:"drifted_directive_ids,omitempty"`
}

type PackVersionDTO struct {
	ID                      string            `json:"id"`
	SnapshotVersion         int64             `json:"snapshot_version"`
	GraphVersion            int64             `json:"graph_version"`
	SpaceVersion            int64             `json:"space_version"`
	AuthorityEpoch          int64             `json:"authority_epoch"`
	SyncRevision            int64             `json:"sync_revision"`
	CompletenessState       CompletenessState `json:"completeness_state"`
	CanonicalSnapshotDigest string            `json:"canonical_snapshot_digest"`
	TokenEstimate           TokenEstimateDTO  `json:"token_estimate"`
	CreatedAt               time.Time         `json:"created_at"`
}

type PackDTO struct {
	ID                     string            `json:"id"`
	WorkspaceID            string            `json:"workspace_id"`
	ContextSpaceID         string            `json:"context_space_id"`
	GraphID                string            `json:"graph_id"`
	PackKey                string            `json:"pack_key"`
	Name                   string            `json:"name"`
	Description            string            `json:"description"`
	Mode                   PackMode          `json:"mode"`
	Status                 PackStatus        `json:"status"`
	ConfigVersion          int64             `json:"config_version"`
	RecipeVersion          int64             `json:"recipe_version"`
	CurrentSnapshotVersion int64             `json:"current_snapshot_version"`
	CompletenessState      CompletenessState `json:"completeness_state"`
	Recipe                 Recipe            `json:"recipe"`
	LatestSnapshot         *PackVersionDTO   `json:"latest_snapshot,omitempty"`
	Staleness              *StalenessDTO     `json:"staleness,omitempty"`
	CreatedAt              time.Time         `json:"created_at"`
	UpdatedAt              time.Time         `json:"updated_at"`
	ArchivedAt             *time.Time        `json:"archived_at,omitempty"`
}

func requireHuman(actor secid.Actor) error {
	if actor.Type == secid.ActorAgent {
		return shared.NewForbiddenError("Agents cannot create or modify Context Packs")
	}
	return nil
}

func mapResolveErr(err error) error {
	switch {
	case errors.Is(err, ErrEmptySnapshot),
		errors.Is(err, ErrArchivedNodeSelected),
		errors.Is(err, ErrInvalidSelectionScope),
		errors.Is(err, ErrArchivedDirectiveSelected):
		return shared.NewValidationError(err.Error(), nil)
	case errors.Is(err, ErrStartingNodeNotFound):
		return shared.NewNotFoundError("Starting node not found in context space")
	case errors.Is(err, ErrDirectiveNotFound):
		return shared.NewNotFoundError("Directive not found in context space")
	case errors.Is(err, ErrDependencyDepthExceeded):
		return shared.NewValidationError(err.Error(), nil)
	case errors.Is(err, ErrNotFound):
		return shared.NewNotFoundError("Context pack not found")
	case errors.Is(err, ErrArchived):
		return shared.NewConflictError("Context pack is archived")
	case errors.Is(err, ErrKeyConflict):
		return shared.NewConflictError("Context pack key already exists in workspace")
	case errors.Is(err, ErrConfigVersionConflict):
		return shared.NewConflictError("Context pack config_version conflict")
	default:
		return err
	}
}

// LoadSpaceSnapshotInputsTx exposes snapshot input loading over a caller-owned
// REPEATABLE READ transaction so the Context Pipeline shares one MVCC snapshot
// across discovery, assembly, prioritization, and final projection.
func (s *Service) LoadSpaceSnapshotInputsTx(ctx context.Context, tx *sql.Tx, workspaceID, spaceID uuid.UUID, actor secid.Actor) (ResolveInput, error) {
	return s.loadSpaceSnapshotInputs(ctx, tx, workspaceID, spaceID, actor)
}

func (s *Service) loadSpaceSnapshotInputs(ctx context.Context, tx *sql.Tx, workspaceID, spaceID uuid.UUID, actor secid.Actor) (ResolveInput, error) {
	var graphID uuid.UUID
	var graphVersion, spaceVersion int64
	var spaceStatus string
	err := tx.QueryRowContext(ctx, `
		SELECT cg.id, cg.graph_version, cs.space_version, cs.status
		  FROM context_spaces cs
		  JOIN context_graphs cg ON cg.context_space_id = cs.id AND cg.workspace_id = cs.workspace_id
		 WHERE cs.workspace_id = $1 AND cs.id = $2
	`, workspaceID, spaceID).Scan(&graphID, &graphVersion, &spaceVersion, &spaceStatus)
	if errors.Is(err, sql.ErrNoRows) {
		return ResolveInput{}, shared.NewNotFoundError("Context space not found")
	}
	if err != nil {
		return ResolveInput{}, err
	}
	if spaceStatus == string(spaces.StatusArchived) {
		return ResolveInput{}, shared.NewConflictError("Context space is archived")
	}

	// Nodes
	nodeRows, err := tx.QueryContext(ctx, `
		SELECT id, context_space_id, graph_id, directive_id, parent_id, name, node_type,
		       summary, content_doc::text, content_schema_version, content_hash,
		       is_master_node, verification_state, status, node_version
		  FROM context_nodes
		 WHERE context_space_id = $1 AND graph_id = $2
	`, spaceID, graphID)
	if err != nil {
		return ResolveInput{}, err
	}
	defer nodeRows.Close()

	nodeInputs := make([]SnapshotNodeInput, 0)
	for nodeRows.Next() {
		var n SnapshotNodeInput
		if err := nodeRows.Scan(
			&n.ID, &n.ContextSpaceID, &n.GraphID, &n.DirectiveID, &n.ParentID,
			&n.Name, &n.NodeType, &n.Summary, &n.ContentDoc, &n.ContentSchemaVer,
			&n.ContentHash, &n.IsMasterNode, &n.VerificationState, &n.Status, &n.NodeVersion,
		); err != nil {
			return ResolveInput{}, err
		}
		nodeInputs = append(nodeInputs, n)
	}
	if err := nodeRows.Err(); err != nil {
		return ResolveInput{}, err
	}

	// Relationships
	relRows, err := tx.QueryContext(ctx, `
		SELECT id, context_space_id, graph_id, source_node_id, target_node_id,
		       relationship_type, label, relationship_version
		  FROM context_relationships
		 WHERE context_space_id = $1 AND graph_id = $2
	`, spaceID, graphID)
	if err != nil {
		return ResolveInput{}, err
	}
	defer relRows.Close()

	relInputs := make([]SnapshotRelInput, 0)
	for relRows.Next() {
		var r SnapshotRelInput
		if err := relRows.Scan(
			&r.ID, &r.ContextSpaceID, &r.GraphID, &r.SourceNodeID, &r.TargetNodeID,
			&r.RelationshipType, &r.Label, &r.RelationshipVersion,
		); err != nil {
			return ResolveInput{}, err
		}
		relInputs = append(relInputs, r)
	}
	if err := relRows.Err(); err != nil {
		return ResolveInput{}, err
	}

	// Directives
	dirRows, err := tx.QueryContext(ctx, `
		SELECT id, context_space_id, graph_id, master_node_id, name, status, directive_version
		  FROM context_directives
		 WHERE context_space_id = $1 AND graph_id = $2
	`, spaceID, graphID)
	if err != nil {
		return ResolveInput{}, err
	}
	defer dirRows.Close()

	dirInputs := make([]SnapshotDirInput, 0)
	for dirRows.Next() {
		var d SnapshotDirInput
		if err := dirRows.Scan(
			&d.ID, &d.ContextSpaceID, &d.GraphID, &d.MasterNodeID, &d.Name, &d.Status, &d.DirectiveVersion,
		); err != nil {
			return ResolveInput{}, err
		}
		dirInputs = append(dirInputs, d)
	}
	if err := dirRows.Err(); err != nil {
		return ResolveInput{}, err
	}

	// Assets & asset references
	assetRows, err := tx.QueryContext(ctx, `
		SELECT id, context_space_id, file_name, mime_type, byte_size, sha256_checksum, asset_version, status
		  FROM context_assets
		 WHERE context_space_id = $1
	`, spaceID)
	if err != nil {
		return ResolveInput{}, err
	}
	defer assetRows.Close()

	assetInputs := make([]SnapshotAssetInput, 0)
	for assetRows.Next() {
		var a SnapshotAssetInput
		if err := assetRows.Scan(
			&a.ID, &a.ContextSpaceID, &a.FileName, &a.MimeType, &a.ByteSize,
			&a.SHA256Checksum, &a.AssetVersion, &a.Status,
		); err != nil {
			return ResolveInput{}, err
		}
		assetInputs = append(assetInputs, a)
	}
	if err := assetRows.Err(); err != nil {
		return ResolveInput{}, err
	}

	linkRows, err := tx.QueryContext(ctx, `
		SELECT context_space_id, asset_id, node_id, component_id
		  FROM context_asset_references
		 WHERE context_space_id = $1
	`, spaceID)
	if err != nil {
		return ResolveInput{}, err
	}
	defer linkRows.Close()

	linkInputs := make([]SnapshotAssetLinkInput, 0)
	for linkRows.Next() {
		var l SnapshotAssetLinkInput
		if err := linkRows.Scan(&l.ContextSpaceID, &l.AssetID, &l.NodeID, &l.ComponentID); err != nil {
			return ResolveInput{}, err
		}
		linkInputs = append(linkInputs, l)
	}
	if err := linkRows.Err(); err != nil {
		return ResolveInput{}, err
	}

	// Authorization grants evaluated from the exact same *sql.Tx MVCC snapshot (non-admin actors).
	var authSet map[uuid.UUID]bool
	if actor.Type != secid.ActorAdmin {
		grantRows, gErr := tx.QueryContext(ctx, `
			SELECT space_id, directive_id, node_id, effect
			  FROM context_access_grants
			 WHERE workspace_id = $1 AND context_space_id = $2
			   AND principal_type = $3 AND principal_id = $4 AND capability = $5
		`, workspaceID, spaceID, string(actor.Type), actor.ID, string(CapPackRead))
		if gErr != nil {
			return ResolveInput{}, gErr
		}
		defer grantRows.Close()

		grants := make([]access.ContextAccessGrant, 0)
		for grantRows.Next() {
			var g access.ContextAccessGrant
			if err := grantRows.Scan(&g.SpaceID, &g.DirectiveID, &g.NodeID, &g.Effect); err != nil {
				return ResolveInput{}, err
			}
			grants = append(grants, g)
		}
		if err := grantRows.Err(); err != nil {
			return ResolveInput{}, err
		}

		baseAllow := actor.HasCapability(string(CapPackRead))
		authSet = make(map[uuid.UUID]bool, len(nodeInputs))
		for _, n := range nodeInputs {
			dirID := n.DirectiveID
			authSet[n.ID] = access.ResolveEffect(baseAllow, grants, spaceID, &dirID, n.ID)
		}
	}

	// Silence unused package imports if future extensions reference DTOs directly.
	_ = assets.DTO{}
	_ = directives.DTO{}
	_ = nodes.DTO{}
	_ = relationships.DTO{}

	return ResolveInput{
		WorkspaceID:       workspaceID,
		ContextSpaceID:    spaceID,
		GraphID:           graphID,
		GraphVersion:      graphVersion,
		SpaceVersion:      spaceVersion,
		AuthorityEpoch:    1,
		SyncRevision:      0,
		Nodes:             nodeInputs,
		Relationships:     relInputs,
		Directives:        dirInputs,
		Assets:            assetInputs,
		AssetLinks:        linkInputs,
		AuthorizedNodeIDs: authSet,
	}, nil
}

func (s *Service) Preview(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req PreviewRequest) (*PreviewResponse, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackRead); err != nil {
		return nil, err
	}
	sqlDB, err := s.DB.DB()
	if err != nil {
		return nil, err
	}
	tx, err := sqlDB.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	in, err := s.loadSpaceSnapshotInputs(ctx, tx, workspaceID, spaceID, actor)
	if err != nil {
		return nil, err
	}
	in.Recipe = req.Recipe
	in.AcknowledgeTrunc = req.AcknowledgeTruncatedDeps

	res, err := Resolve(in)
	if err != nil {
		return nil, mapResolveErr(err)
	}

	return &PreviewResponse{
		ContextSpaceID:          spaceID.String(),
		GraphID:                 in.GraphID.String(),
		GraphVersion:            in.GraphVersion,
		SpaceVersion:            in.SpaceVersion,
		CompletenessState:       res.CompletenessState,
		CanonicalSnapshotDigest: res.CanonicalSnapshotDigest,
		TokenEstimate:           res.TokenEstimate,
		Payload:                 res.Payload,
		OptionalCandidates:      res.OptionalCandidates,
		TruncatedFrontiers:      res.TruncatedFrontiers,
	}, nil
}

func (s *Service) CreatePack(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req CreatePackRequest) (*PackDTO, error) {
	if err := requireHuman(actor); err != nil {
		return nil, err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackWrite); err != nil {
		return nil, err
	}
	mode := req.Mode
	if mode == "" {
		mode = ModeSnapshot
	}
	saveSnap := mode == ModeSnapshot
	if req.SaveInitialSnapshot != nil {
		saveSnap = *req.SaveInitialSnapshot
	}

	// Lookup graph ownership
	var graphID uuid.UUID
	var spaceStatus string
	if err := s.DB.WithContext(ctx).Raw(`
		SELECT cg.id, cs.status
		  FROM context_spaces cs
		  JOIN context_graphs cg ON cg.context_space_id = cs.id AND cg.workspace_id = cs.workspace_id
		 WHERE cs.workspace_id = ? AND cs.id = ?
	`, workspaceID, spaceID).Row().Scan(&graphID, &spaceStatus); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, shared.NewNotFoundError("Context space not found")
		}
		return nil, err
	}
	if spaceStatus == string(spaces.StatusArchived) {
		return nil, shared.NewConflictError("Context space is archived")
	}

	recipeBytes, _ := json.Marshal(req.Recipe)
	now := time.Now().UTC()
	pack := &ContextPack{
		WorkspaceID:       workspaceID,
		ContextSpaceID:    spaceID,
		GraphID:           graphID,
		PackKey:           strings.TrimSpace(req.PackKey),
		Name:              strings.TrimSpace(req.Name),
		Description:       strings.TrimSpace(req.Description),
		Mode:              mode,
		Status:            StatusActive,
		ConfigVersion:     1,
		RecipeVersion:     1,
		CompletenessState: CompletenessComplete,
		RecipeJSONB:       string(recipeBytes),
		CreatedBy:         actor.ID,
		CreatedAt:         now,
		UpdatedAt:         now,
	}
	if err := s.Repository.Create(ctx, pack); err != nil {
		return nil, mapResolveErr(err)
	}

	if saveSnap {
		if _, err := s.CreateSnapshot(ctx, workspaceID, spaceID, pack.ID, actor, SaveSnapshotRequest{
			AcknowledgeTruncatedDeps: req.AcknowledgeTruncatedDeps,
		}); err != nil {
			return nil, err
		}
	}
	return s.GetPack(ctx, workspaceID, spaceID, pack.ID, actor)
}

// CreateSnapshot executes resolution AND atomic persistence inside ONE
// lock-before-BEGIN REPEATABLE READ transaction (v2.2 §1 & §3).
func (s *Service) CreateSnapshot(ctx context.Context, workspaceID, spaceID, packID uuid.UUID, actor secid.Actor, req SaveSnapshotRequest) (*PackVersionDTO, error) {
	if err := requireHuman(actor); err != nil {
		return nil, err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackWrite); err != nil {
		return nil, err
	}

	sqlDB, err := s.DB.DB()
	if err != nil {
		return nil, err
	}
	conn, err := sqlDB.Conn(ctx)
	if err != nil {
		return nil, err
	}
	defer conn.Close()

	lockKey := WorkspaceAdvisoryLockKey(workspaceID)
	if _, err := conn.ExecContext(ctx, "SELECT pg_advisory_lock($1)", lockKey); err != nil {
		return nil, fmt.Errorf("acquire workspace advisory lock: %w", err)
	}
	defer func() {
		_, _ = conn.ExecContext(context.Background(), "SELECT pg_advisory_unlock($1)", lockKey)
	}()

	tx, err := conn.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return nil, err
	}
	committed := false
	defer func() {
		if !committed {
			_ = tx.Rollback()
		}
	}()

	var recipeRaw, packStatus string
	var graphID uuid.UUID
	err = tx.QueryRowContext(ctx, `
		SELECT graph_id, recipe_jsonb::text, status
		  FROM context_packs
		 WHERE id = $1 AND workspace_id = $2 AND context_space_id = $3
	`, packID, workspaceID, spaceID).Scan(&graphID, &recipeRaw, &packStatus)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, shared.NewNotFoundError("Context pack not found")
	}
	if err != nil {
		return nil, err
	}
	if packStatus == string(StatusArchived) {
		return nil, shared.NewConflictError("Context pack is archived")
	}

	var recipe Recipe
	_ = json.Unmarshal([]byte(recipeRaw), &recipe)

	in, err := s.loadSpaceSnapshotInputs(ctx, tx, workspaceID, spaceID, actor)
	if err != nil {
		return nil, err
	}
	in.Recipe = recipe
	in.AcknowledgeTrunc = req.AcknowledgeTruncatedDeps

	res, err := Resolve(in)
	if err != nil {
		return nil, mapResolveErr(err)
	}
	if res.CompletenessState == CompletenessIncompleteDependencyDepth {
		return nil, shared.NewValidationError(
			fmt.Sprintf("DEPENDENCY_DEPTH_EXCEEDED: %d mandatory depends_on frontier(s) remain beyond max_hops; widen max_hops or pass acknowledge_truncated_dependencies=true", len(res.TruncatedFrontiers)),
			nil,
		)
	}

	now := time.Now().UTC()
	var allocatedVersion int64
	if err := tx.QueryRowContext(ctx, `
		UPDATE context_packs
		   SET current_snapshot_version = current_snapshot_version + 1,
		       completeness_state = $4,
		       updated_at = $5
		 WHERE id = $1 AND workspace_id = $2 AND context_space_id = $3 AND status = 'active'
		 RETURNING current_snapshot_version
	`, packID, workspaceID, spaceID, string(res.CompletenessState), now).Scan(&allocatedVersion); err != nil {
		return nil, err
	}

	verID := shared.NewID()
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO context_pack_versions (
			id, pack_id, context_space_id, graph_id, snapshot_version,
			graph_version, space_version, authority_epoch, sync_revision,
			completeness_state, canonical_snapshot_digest, payload_jsonb,
			token_estimate_jsonb, created_by, created_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,1,0,$8,$9,$10::jsonb,$11::jsonb,$12,$13)
	`, verID, packID, spaceID, graphID, allocatedVersion,
		in.GraphVersion, in.SpaceVersion, string(res.CompletenessState),
		res.CanonicalSnapshotDigest, res.PayloadJSON, res.TokenEstimateJSON, actor.ID, now); err != nil {
		return nil, err
	}

	for _, ref := range res.NodeRefs {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_node_refs (
				pack_version_id, context_space_id, graph_id, directive_id, node_id,
				saved_node_version, saved_content_hash, saved_status,
				saved_verification_state, selection_reason, via_relationship_id, depth
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
		`, verID, ref.ContextSpaceID, ref.GraphID, ref.DirectiveID, ref.NodeID,
			ref.SavedNodeVersion, ref.SavedContentHash, ref.SavedStatus,
			ref.SavedVerificationState, ref.SelectionReason, ref.ViaRelationshipID, ref.Depth); err != nil {
			return nil, err
		}
	}
	for _, ref := range res.RelationshipRefs {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_relationship_refs (
				pack_version_id, context_space_id, graph_id, relationship_id,
				source_node_id, target_node_id, relationship_type,
				saved_relationship_version, saved_status
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
		`, verID, ref.ContextSpaceID, ref.GraphID, ref.RelationshipID,
			ref.SourceNodeID, ref.TargetNodeID, ref.RelationshipType,
			ref.SavedRelationshipVersion, ref.SavedStatus); err != nil {
			return nil, err
		}
	}
	for _, ref := range res.AssetRefs {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_asset_refs (
				pack_version_id, context_space_id, graph_id, asset_id, node_id,
				component_id, saved_asset_version, saved_sha256_checksum, saved_status
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
		`, verID, ref.ContextSpaceID, ref.GraphID, ref.AssetID, ref.NodeID,
			ref.ComponentID, ref.SavedAssetVersion, ref.SavedSHA256Checksum, ref.SavedStatus); err != nil {
			return nil, err
		}
	}
	for _, ref := range res.DirectiveRefs {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_directive_refs (
				pack_version_id, context_space_id, graph_id, directive_id,
				saved_directive_version, saved_directive_status
			) VALUES ($1,$2,$3,$4,$5,$6)
		`, verID, ref.ContextSpaceID, ref.GraphID, ref.DirectiveID,
			ref.SavedDirectiveVersion, ref.SavedDirectiveStatus); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	committed = true

	return &PackVersionDTO{
		ID:                      verID.String(),
		SnapshotVersion:         allocatedVersion,
		GraphVersion:            in.GraphVersion,
		SpaceVersion:            in.SpaceVersion,
		AuthorityEpoch:          1,
		SyncRevision:            0,
		CompletenessState:       res.CompletenessState,
		CanonicalSnapshotDigest: res.CanonicalSnapshotDigest,
		TokenEstimate:           res.TokenEstimate,
		CreatedAt:               now,
	}, nil
}

func (s *Service) ComputeStaleness(ctx context.Context, ver *ContextPackVersion) (*StalenessDTO, error) {
	out := &StalenessDTO{SavedGraphVersion: ver.GraphVersion}

	if err := s.DB.WithContext(ctx).Raw(`
		SELECT graph_version FROM context_graphs WHERE id = ?
	`, ver.GraphID).Scan(&out.CurrentGraphVersion).Error; err != nil {
		return nil, err
	}
	out.GraphVersionChanged = out.CurrentGraphVersion != out.SavedGraphVersion

	// 1. Node drift
	s.DB.WithContext(ctx).Raw(`
		SELECT r.node_id::text
		  FROM context_pack_node_refs r
		  LEFT JOIN context_nodes n ON n.id = r.node_id
		 WHERE r.pack_version_id = ?
		   AND (n.id IS NULL
		        OR n.node_version <> r.saved_node_version
		        OR n.content_hash <> r.saved_content_hash
		        OR n.status <> r.saved_status
		        OR n.verification_state <> r.saved_verification_state)
		 ORDER BY r.node_id
	`, ver.ID).Scan(&out.DriftedNodeIDs)
	out.DriftedNodeCount = len(out.DriftedNodeIDs)

	// 2. Relationship drift
	s.DB.WithContext(ctx).Raw(`
		SELECT r.relationship_id::text
		  FROM context_pack_relationship_refs r
		  LEFT JOIN context_relationships rel ON rel.id = r.relationship_id
		 WHERE r.pack_version_id = ?
		   AND (rel.id IS NULL OR rel.relationship_version <> r.saved_relationship_version)
		 ORDER BY r.relationship_id
	`, ver.ID).Scan(&out.DriftedRelationshipIDs)
	out.DriftedRelationshipCount = len(out.DriftedRelationshipIDs)

	// 3. Asset drift
	s.DB.WithContext(ctx).Raw(`
		SELECT DISTINCT r.asset_id::text
		  FROM context_pack_asset_refs r
		  LEFT JOIN context_assets a ON a.id = r.asset_id
		 WHERE r.pack_version_id = ?
		   AND (a.id IS NULL
		        OR a.asset_version <> r.saved_asset_version
		        OR a.sha256_checksum <> r.saved_sha256_checksum
		        OR a.status <> r.saved_status)
		 ORDER BY r.asset_id::text
	`, ver.ID).Scan(&out.DriftedAssetIDs)
	out.DriftedAssetCount = len(out.DriftedAssetIDs)

	// 4. Directive drift
	s.DB.WithContext(ctx).Raw(`
		SELECT r.directive_id::text
		  FROM context_pack_directive_refs r
		  LEFT JOIN context_directives d ON d.id = r.directive_id
		 WHERE r.pack_version_id = ?
		   AND (d.id IS NULL
		        OR d.directive_version <> r.saved_directive_version
		        OR d.status <> r.saved_directive_status)
		 ORDER BY r.directive_id
	`, ver.ID).Scan(&out.DriftedDirectiveIDs)
	out.DriftedDirectiveCount = len(out.DriftedDirectiveIDs)

	out.IsStale = (out.DriftedNodeCount + out.DriftedRelationshipCount + out.DriftedAssetCount + out.DriftedDirectiveCount) > 0
	return out, nil
}

func (s *Service) ListPacks(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, includeArchived bool) ([]PackDTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackRead); err != nil {
		return nil, err
	}
	q := s.DB.WithContext(ctx).Where("workspace_id = ? AND context_space_id = ?", workspaceID, spaceID)
	if !includeArchived {
		q = q.Where("status = ?", StatusActive)
	}
	var packs []ContextPack
	if err := q.Order("updated_at DESC").Find(&packs).Error; err != nil {
		return nil, err
	}
	out := make([]PackDTO, 0, len(packs))
	for i := range packs {
		out = append(out, toPackDTO(&packs[i], nil, nil))
	}
	return out, nil
}

func (s *Service) GetPack(ctx context.Context, workspaceID, spaceID, packID uuid.UUID, actor secid.Actor) (*PackDTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackRead); err != nil {
		return nil, err
	}
	pack, err := s.Repository.GetByID(ctx, workspaceID, spaceID, packID)
	if err != nil {
		return nil, mapResolveErr(err)
	}
	var latestDTO *PackVersionDTO
	var staleness *StalenessDTO
	if pack.CurrentSnapshotVersion > 0 {
		var ver ContextPackVersion
		if err := s.DB.WithContext(ctx).
			Where("pack_id = ? AND context_space_id = ? AND snapshot_version = ?", pack.ID, spaceID, pack.CurrentSnapshotVersion).
			First(&ver).Error; err == nil {
			var tok TokenEstimateDTO
			_ = json.Unmarshal([]byte(ver.TokenEstimateJSONB), &tok)
			latestDTO = &PackVersionDTO{
				ID:                      ver.ID.String(),
				SnapshotVersion:         ver.SnapshotVersion,
				GraphVersion:            ver.GraphVersion,
				SpaceVersion:            ver.SpaceVersion,
				AuthorityEpoch:          ver.AuthorityEpoch,
				SyncRevision:            ver.SyncRevision,
				CompletenessState:       ver.CompletenessState,
				CanonicalSnapshotDigest: ver.CanonicalSnapshotDigest,
				TokenEstimate:           tok,
				CreatedAt:               ver.CreatedAt,
			}
			staleness, _ = s.ComputeStaleness(ctx, &ver)
		}
	}
	dto := toPackDTO(pack, latestDTO, staleness)
	return &dto, nil
}

func (s *Service) UpdateConfig(ctx context.Context, workspaceID, spaceID, packID uuid.UUID, actor secid.Actor, req UpdatePackRequest) (*PackDTO, error) {
	if err := requireHuman(actor); err != nil {
		return nil, err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackWrite); err != nil {
		return nil, err
	}
	in := UpdateConfigInput{
		PackID:            packID,
		ContextSpaceID:    spaceID,
		BaseConfigVersion: req.BaseConfigVersion,
		Name:              req.Name,
		Description:       req.Description,
		Mode:              req.Mode,
		UpdatedAt:         time.Now().UTC(),
	}
	if req.Recipe != nil {
		b, _ := json.Marshal(req.Recipe)
		s := string(b)
		in.RecipeJSONB = &s
	}
	if _, err := s.Repository.UpdateConfig(ctx, in); err != nil {
		return nil, mapResolveErr(err)
	}
	return s.GetPack(ctx, workspaceID, spaceID, packID, actor)
}

func (s *Service) ArchivePack(ctx context.Context, workspaceID, spaceID, packID uuid.UUID, actor secid.Actor) (*PackDTO, error) {
	if err := requireHuman(actor); err != nil {
		return nil, err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackWrite); err != nil {
		return nil, err
	}
	if _, err := s.Repository.Archive(ctx, workspaceID, spaceID, packID, time.Now().UTC()); err != nil {
		return nil, mapResolveErr(err)
	}
	return s.GetPack(ctx, workspaceID, spaceID, packID, actor)
}

func (s *Service) RestorePack(ctx context.Context, workspaceID, spaceID, packID uuid.UUID, actor secid.Actor) (*PackDTO, error) {
	if err := requireHuman(actor); err != nil {
		return nil, err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackWrite); err != nil {
		return nil, err
	}
	if _, err := s.Repository.Restore(ctx, workspaceID, spaceID, packID, time.Now().UTC()); err != nil {
		return nil, mapResolveErr(err)
	}
	return s.GetPack(ctx, workspaceID, spaceID, packID, actor)
}

func toPackDTO(p *ContextPack, latest *PackVersionDTO, staleness *StalenessDTO) PackDTO {
	var recipe Recipe
	_ = json.Unmarshal([]byte(p.RecipeJSONB), &recipe)
	return PackDTO{
		ID:                     p.ID.String(),
		WorkspaceID:            p.WorkspaceID.String(),
		ContextSpaceID:         p.ContextSpaceID.String(),
		GraphID:                p.GraphID.String(),
		PackKey:                p.PackKey,
		Name:                   p.Name,
		Description:            p.Description,
		Mode:                   p.Mode,
		Status:                 p.Status,
		ConfigVersion:          p.ConfigVersion,
		RecipeVersion:          p.RecipeVersion,
		CurrentSnapshotVersion: p.CurrentSnapshotVersion,
		CompletenessState:      p.CompletenessState,
		Recipe:                 recipe,
		LatestSnapshot:         latest,
		Staleness:              staleness,
		CreatedAt:              p.CreatedAt,
		UpdatedAt:              p.UpdatedAt,
		ArchivedAt:             p.ArchivedAt,
	}
}
