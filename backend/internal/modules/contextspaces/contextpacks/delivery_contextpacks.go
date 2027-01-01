package contextpacks

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/receipts"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

// AgentDirectiveMetaDTO contains directive metadata derived strictly from
// authorized items present in the delivered projection.
type AgentDirectiveMetaDTO struct {
	DirectiveID   string `json:"directive_id"`
	DirectiveName string `json:"directive_name"`
}

// AgentPackSummaryDTO is the authorization-filtered summary returned by
// referenzo_list_context_packs. Unauthorized or empty-after-filter packs are
// omitted completely so pack names/descriptions are never leaked.
type AgentPackSummaryDTO struct {
	PackID                 string            `json:"pack_id"`
	PackKey                string            `json:"pack_key"`
	Name                   string            `json:"name"`
	Description            string            `json:"description"`
	Mode                   PackMode          `json:"mode"`
	ContextSpaceID         string            `json:"context_space_id"`
	GraphID                string            `json:"graph_id"`
	ConfigVersion          int64             `json:"config_version"`
	RecipeVersion          int64             `json:"recipe_version"`
	CurrentSnapshotVersion int64             `json:"current_snapshot_version"`
	CompletenessState      CompletenessState `json:"completeness_state"`
	UpdatedAt              time.Time         `json:"updated_at"`
}

// AgentPackDeliveryDTO is the authorized Agent Delivery Projection returned by
// referenzo_get_context_pack for both Snapshot and Live modes.
//
// Invariant: Every field is projected strictly through the actor's current
// authorization grants from a single consistent MVCC snapshot. Non-admin
// agents receive filtered=true/false without exact denied counts or
// unauthorized IDs in any nested field.
type AgentPackDeliveryDTO struct {
	PackID                  string                  `json:"pack_id"`
	PackKey                 string                  `json:"pack_key"`
	Name                    string                  `json:"name"`
	Description             string                  `json:"description"`
	Mode                    PackMode                `json:"mode"`
	ContextSpaceID          string                  `json:"context_space_id"`
	GraphID                 string                  `json:"graph_id"`
	SnapshotVersion         int64                   `json:"snapshot_version,omitempty"`
	GraphVersion            int64                   `json:"graph_version"`
	SpaceVersion            int64                   `json:"space_version"`
	AuthorityEpoch          int64                   `json:"authority_epoch"`
	SyncRevision            int64                   `json:"sync_revision"`
	CompletenessState       CompletenessState       `json:"completeness_state"`
	Filtered                bool                    `json:"filtered"`
	CanonicalSnapshotDigest string                  `json:"canonical_snapshot_digest,omitempty"`
	DeliveryDigest          string                  `json:"delivery_digest"`
	Directives              []AgentDirectiveMetaDTO `json:"directives"`
	Items                   []ResolvedItemDTO       `json:"items"`
	MandatoryConstraints    []ConstraintDTO         `json:"mandatory_constraints"`
	Relationships           []ResolvedRelDTO        `json:"relationships"`
	Assets                  []ResolvedAssetDTO      `json:"assets"`
	Blockers                []BlockerDTO            `json:"blockers"`
	Conflicts               []ConflictDTO           `json:"conflicts"`
	Warnings                []string                `json:"warnings"`
	TokenEstimate           TokenEstimateDTO        `json:"token_estimate"`
}

// deliveryDigestInput defines the exact deterministic structure hashed into
// delivery_digest via CanonicalDigest.
type deliveryDigestInput struct {
	Mode                 PackMode                `json:"mode"`
	CompletenessState    CompletenessState       `json:"completeness_state"`
	Filtered             bool                    `json:"filtered"`
	GraphVersion         int64                   `json:"graph_version"`
	SpaceVersion         int64                   `json:"space_version"`
	Directives           []AgentDirectiveMetaDTO `json:"directives"`
	Items                []ResolvedItemDTO       `json:"items"`
	MandatoryConstraints []ConstraintDTO         `json:"mandatory_constraints"`
	Relationships        []ResolvedRelDTO        `json:"relationships"`
	Assets               []ResolvedAssetDTO      `json:"assets"`
	Blockers             []BlockerDTO            `json:"blockers"`
	Conflicts            []ConflictDTO           `json:"conflicts"`
	Warnings             []string                `json:"warnings"`
}

// GetDeliveryRequest identifies a pack to retrieve for an agent.
type GetDeliveryRequest struct {
	PackID          *uuid.UUID
	PackKey         string
	SnapshotVersion *int64 // optional explicit snapshot version; defaults to latest
	IdempotencyKey  *string
	CorrelationID   string
}

// loadActorGrantsTx reads current context_access_grants inside the active
// REPEATABLE READ transaction so authorization decisions share one MVCC view
// with canonical graph/snapshot data.
func loadActorGrantsTx(ctx context.Context, tx *sql.Tx, workspaceID, spaceID uuid.UUID, actor secid.Actor) ([]access.ContextAccessGrant, error) {
	rows, err := tx.QueryContext(ctx, `
		SELECT space_id, directive_id, node_id, effect
		  FROM context_access_grants
		 WHERE workspace_id = $1 AND context_space_id = $2
		   AND principal_type = $3 AND principal_id = $4 AND capability = $5
	`, workspaceID, spaceID, string(actor.Type), actor.ID, string(CapPackRead))
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	grants := make([]access.ContextAccessGrant, 0)
	for rows.Next() {
		var g access.ContextAccessGrant
		if err := rows.Scan(&g.SpaceID, &g.DirectiveID, &g.NodeID, &g.Effect); err != nil {
			return nil, err
		}
		grants = append(grants, g)
	}
	return grants, rows.Err()
}

// ListAuthorizedPacks returns only active Context Packs in the Space for which
// the actor can currently read at least one node. Packs that are archived,
// empty, or fully filtered out are omitted so metadata is never leaked.
func (s *Service) ListAuthorizedPacks(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, limit, offset int) ([]AgentPackSummaryDTO, int, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackRead); err != nil {
		return nil, 0, err
	}
	sqlDB, err := s.DB.DB()
	if err != nil {
		return nil, 0, err
	}
	tx, err := sqlDB.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, 0, err
	}
	defer func() { _ = tx.Rollback() }()

	// Verify space exists and is active.
	var spaceStatus string
	err = tx.QueryRowContext(ctx, `
		SELECT status FROM context_spaces WHERE workspace_id = $1 AND id = $2
	`, workspaceID, spaceID).Scan(&spaceStatus)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, 0, shared.NewNotFoundError("Context space not found")
	}
	if err != nil {
		return nil, 0, err
	}
	if spaceStatus == string(spaces.StatusArchived) {
		return nil, 0, shared.NewNotFoundError("Context space not found")
	}

	var grants []access.ContextAccessGrant
	if actor.Type != secid.ActorAdmin {
		grants, err = loadActorGrantsTx(ctx, tx, workspaceID, spaceID, actor)
		if err != nil {
			return nil, 0, err
		}
	}
	baseAllow := actor.Type == secid.ActorAdmin || actor.HasCapability(string(CapPackRead))

	rows, err := tx.QueryContext(ctx, `
		SELECT id, pack_key, name, description, mode, context_space_id, graph_id,
		       config_version, recipe_version, current_snapshot_version,
		       completeness_state, recipe_jsonb::text, updated_at
		  FROM context_packs
		 WHERE workspace_id = $1 AND context_space_id = $2 AND status = 'active'
		 ORDER BY updated_at DESC, id ASC
	`, workspaceID, spaceID)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	type packRow struct {
		summary   AgentPackSummaryDTO
		recipeRaw string
	}
	rawPacks := make([]packRow, 0)
	for rows.Next() {
		var p AgentPackSummaryDTO
		var id, csID, gID uuid.UUID
		var mode, comp, recipeRaw string
		if err := rows.Scan(
			&id, &p.PackKey, &p.Name, &p.Description, &mode, &csID, &gID,
			&p.ConfigVersion, &p.RecipeVersion, &p.CurrentSnapshotVersion,
			&comp, &recipeRaw, &p.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		p.PackID = id.String()
		p.ContextSpaceID = csID.String()
		p.GraphID = gID.String()
		p.Mode = PackMode(mode)
		p.CompletenessState = CompletenessState(comp)
		rawPacks = append(rawPacks, packRow{summary: p, recipeRaw: recipeRaw})
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	// Build node -> directive map once inside the same snapshot for live recipe checks.
	dirByNode := map[uuid.UUID]uuid.UUID{}
	if actor.Type != secid.ActorAdmin {
		nRows, nErr := tx.QueryContext(ctx, `
			SELECT id, directive_id FROM context_nodes WHERE context_space_id = $1
		`, spaceID)
		if nErr != nil {
			return nil, 0, nErr
		}
		defer nRows.Close()
		for nRows.Next() {
			var nid, did uuid.UUID
			if err := nRows.Scan(&nid, &did); err != nil {
				return nil, 0, err
			}
			dirByNode[nid] = did
		}
		if err := nRows.Err(); err != nil {
			return nil, 0, err
		}
	}

	authorized := make([]AgentPackSummaryDTO, 0, len(rawPacks))
	for _, pr := range rawPacks {
		packID, _ := uuid.Parse(pr.summary.PackID)
		visible := false

		if pr.summary.Mode == ModeSnapshot {
			if pr.summary.CurrentSnapshotVersion == 0 {
				continue
			}
			if actor.Type == secid.ActorAdmin {
				visible = true
			} else {
				refRows, rErr := tx.QueryContext(ctx, `
					SELECT r.node_id, r.directive_id
					  FROM context_pack_node_refs r
					  JOIN context_pack_versions v ON v.id = r.pack_version_id
					 WHERE v.pack_id = $1 AND v.context_space_id = $2 AND v.snapshot_version = $3
				`, packID, spaceID, pr.summary.CurrentSnapshotVersion)
				if rErr != nil {
					return nil, 0, rErr
				}
				for refRows.Next() {
					var nid, did uuid.UUID
					if err := refRows.Scan(&nid, &did); err != nil {
						_ = refRows.Close()
						return nil, 0, err
					}
					d := did
					if access.ResolveEffect(baseAllow, grants, spaceID, &d, nid) {
						visible = true
						break
					}
				}
				_ = refRows.Close()
			}
		} else {
			// Live pack: visible if at least one selected starting node is currently authorized.
			var recipe Recipe
			_ = json.Unmarshal([]byte(pr.recipeRaw), &recipe)
			if actor.Type == secid.ActorAdmin {
				visible = len(recipe.SelectedNodeIDs) > 0
			} else {
				for _, rawID := range recipe.SelectedNodeIDs {
					nid, err := uuid.Parse(strings.TrimSpace(rawID))
					if err != nil {
						continue
					}
					did, ok := dirByNode[nid]
					if !ok {
						continue
					}
					d := did
					if access.ResolveEffect(baseAllow, grants, spaceID, &d, nid) {
						visible = true
						break
					}
				}
			}
		}

		if visible {
			authorized = append(authorized, pr.summary)
		}
	}

	total := len(authorized)
	if offset < 0 {
		offset = 0
	}
	if limit <= 0 {
		limit = 50
	}
	if offset >= total {
		return []AgentPackSummaryDTO{}, total, nil
	}
	end := offset + limit
	if end > total {
		end = total
	}
	return authorized[offset:end], total, nil
}

// GetPackDelivery computes and returns the authorized Agent Delivery Projection
// for a single Context Pack (snapshot or live).
//
// Returns shared.CodeNotFound when the Pack is missing, archived, unauthorized,
// has no snapshot (in snapshot mode), or becomes empty after authorization
// filtering — preventing name/description or existence leakage.
//
// After the read-only snapshot transaction finishes and the delivery digest is
// finalized, records a metadata-only delivery receipt via the shared ReceiptWriter
// without exposing receipt internals in AgentPackDeliveryDTO.
func (s *Service) GetPackDelivery(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req GetDeliveryRequest) (*AgentPackDeliveryDTO, error) {
	startedAt := time.Now().UTC()
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapPackRead); err != nil {
		return nil, err
	}
	if req.PackID == nil && strings.TrimSpace(req.PackKey) == "" {
		return nil, shared.NewValidationError("pack_id or pack_key is required", nil)
	}

	var idemKey *string
	if req.IdempotencyKey != nil {
		if k := strings.TrimSpace(*req.IdempotencyKey); k != "" {
			idemKey = &k
		}
	}
	packIDStr := ""
	if req.PackID != nil {
		packIDStr = req.PackID.String()
	}
	var snapVer int64
	if req.SnapshotVersion != nil && *req.SnapshotVersion > 0 {
		snapVer = *req.SnapshotVersion
	}
	// Initial mode guess before DB lookup; updated to exact delivered mode on completion.
	initialMode := receipts.ModePackSnapshot
	baseReceipt := receipts.DeliveryReceipt{
		WorkspaceID:               workspaceID,
		ActorID:                   actor.ID,
		ActorType:                 actor.Type,
		DeliveryMode:              initialMode,
		IdempotencyKey:            idemKey,
		RequestFingerprintVersion: receipts.RequestFingerprintVersionV1,
		RequestFingerprint: receipts.ComputeRequestFingerprintV1(receipts.FingerprintInput{
			DeliveryMode:    initialMode,
			SpaceID:         spaceID.String(),
			PackID:          packIDStr,
			PackKey:         strings.TrimSpace(req.PackKey),
			SnapshotVersion: snapVer,
		}),
		EstimatorVersion: EstimatorVersion,
		DigestVersion:    receipts.DigestVersionV1,
		RecordedAt:       startedAt,
	}

	if err := ctx.Err(); err != nil {
		baseReceipt.Status = receipts.StatusCancelled
		baseReceipt.ErrorCode = "CONTEXT_CANCELLED"
		baseReceipt.DurationMs = int(time.Since(startedAt).Milliseconds())
		_ = s.recordPackReceipt(req.CorrelationID, baseReceipt)
		return nil, err
	}

	out, err := s.runPackDeliveryTx(ctx, workspaceID, spaceID, actor, req)
	baseReceipt.DurationMs = int(time.Since(startedAt).Milliseconds())
	if err != nil {
		switch {
		case errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded):
			baseReceipt.Status = receipts.StatusCancelled
			baseReceipt.ErrorCode = "CONTEXT_CANCELLED"
		case isPackNotFoundError(err):
			now := time.Now().UTC()
			baseReceipt.Status = receipts.StatusNoMatch
			baseReceipt.ErrorCode = shared.CodeNotFound
			baseReceipt.CompletedAt = &now
		default:
			baseReceipt.Status = receipts.StatusFailed
			baseReceipt.ErrorCode = classifyPackErrorCode(err)
		}
		if conflictErr := s.recordPackReceipt(req.CorrelationID, baseReceipt); conflictErr != nil {
			return nil, conflictErr
		}
		return nil, err
	}

	completedAt := time.Now().UTC()
	mode := receipts.ModePackSnapshot
	var snapVerPtr *int64
	if out.Mode == ModeLive {
		mode = receipts.ModePackLive
	} else if out.SnapshotVersion > 0 {
		sv := out.SnapshotVersion
		snapVerPtr = &sv
	}
	packUUID, _ := uuid.Parse(out.PackID)
	graphUUID, _ := uuid.Parse(out.GraphID)
	gv, sv := out.GraphVersion, out.SpaceVersion

	baseReceipt.DeliveryMode = mode
	baseReceipt.Status = receipts.StatusCompleted
	baseReceipt.CompletedAt = &completedAt
	baseReceipt.ContextSpaceID = &spaceID
	baseReceipt.GraphID = &graphUUID
	baseReceipt.GraphVersion = &gv
	baseReceipt.SpaceVersion = &sv
	baseReceipt.PackID = &packUUID
	baseReceipt.SnapshotVersion = snapVerPtr
	baseReceipt.CompletenessState = string(out.CompletenessState)
	baseReceipt.BudgetEstimated = out.TokenEstimate.EstimatedTotalTokens
	if out.TokenEstimate.EstimatorVersion != "" {
		baseReceipt.EstimatorVersion = out.TokenEstimate.EstimatorVersion
	}
	baseReceipt.Filtered = out.Filtered
	baseReceipt.DeliveredNodeCount = len(out.Items)
	baseReceipt.DeliveredRelCount = len(out.Relationships)
	baseReceipt.DeliveryDigest = out.DeliveryDigest

	if conflictErr := s.recordPackReceipt(req.CorrelationID, baseReceipt); conflictErr != nil {
		return nil, conflictErr
	}
	return out, nil
}

func (s *Service) runPackDeliveryTx(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req GetDeliveryRequest) (*AgentPackDeliveryDTO, error) {
	sqlDB, err := s.DB.DB()
	if err != nil {
		return nil, err
	}
	tx, err := sqlDB.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	// Verify space exists and is active.
	var spaceStatus string
	err = tx.QueryRowContext(ctx, `
		SELECT status FROM context_spaces WHERE workspace_id = $1 AND id = $2
	`, workspaceID, spaceID).Scan(&spaceStatus)
	if errors.Is(err, sql.ErrNoRows) || spaceStatus == string(spaces.StatusArchived) {
		return nil, shared.NewNotFoundError("Context pack not found")
	}
	if err != nil {
		return nil, err
	}

	var pack ContextPack
	var queryErr error
	if req.PackID != nil {
		queryErr = tx.QueryRowContext(ctx, `
			SELECT id, workspace_id, context_space_id, graph_id, pack_key, name, description,
			       mode, status, config_version, recipe_version, current_snapshot_version,
			       completeness_state, recipe_jsonb::text
			  FROM context_packs
			 WHERE workspace_id = $1 AND context_space_id = $2 AND id = $3 AND status = 'active'
		`, workspaceID, spaceID, *req.PackID).Scan(
			&pack.ID, &pack.WorkspaceID, &pack.ContextSpaceID, &pack.GraphID,
			&pack.PackKey, &pack.Name, &pack.Description, &pack.Mode, &pack.Status,
			&pack.ConfigVersion, &pack.RecipeVersion, &pack.CurrentSnapshotVersion,
			&pack.CompletenessState, &pack.RecipeJSONB,
		)
	} else {
		queryErr = tx.QueryRowContext(ctx, `
			SELECT id, workspace_id, context_space_id, graph_id, pack_key, name, description,
			       mode, status, config_version, recipe_version, current_snapshot_version,
			       completeness_state, recipe_jsonb::text
			  FROM context_packs
			 WHERE workspace_id = $1 AND context_space_id = $2 AND pack_key = $3 AND status = 'active'
		`, workspaceID, spaceID, strings.TrimSpace(req.PackKey)).Scan(
			&pack.ID, &pack.WorkspaceID, &pack.ContextSpaceID, &pack.GraphID,
			&pack.PackKey, &pack.Name, &pack.Description, &pack.Mode, &pack.Status,
			&pack.ConfigVersion, &pack.RecipeVersion, &pack.CurrentSnapshotVersion,
			&pack.CompletenessState, &pack.RecipeJSONB,
		)
	}
	if errors.Is(queryErr, sql.ErrNoRows) {
		return nil, shared.NewNotFoundError("Context pack not found")
	}
	if queryErr != nil {
		return nil, queryErr
	}

	if pack.Mode == ModeLive && req.SnapshotVersion == nil {
		return s.buildLiveDeliveryTx(ctx, tx, workspaceID, spaceID, actor, &pack)
	}
	return s.buildSnapshotDeliveryTx(ctx, tx, workspaceID, spaceID, actor, &pack, req.SnapshotVersion)
}

func (s *Service) recordPackReceipt(correlationID string, rec receipts.DeliveryReceipt) error {
	if s.Receipts == nil {
		return nil
	}
	_, err := s.Receipts.Record(correlationID, rec)
	if errors.Is(err, receipts.ErrIdempotencyConflict) || errors.Is(err, receipts.ErrIdempotencyResultChanged) {
		return shared.NewConflictError(err.Error())
	}
	// Best-effort non-fatal persistence (already logged by shared Writer).
	return nil
}

func isPackNotFoundError(err error) bool {
	var appErr *shared.AppError
	return errors.As(err, &appErr) && appErr.Code == shared.CodeNotFound
}

func classifyPackErrorCode(err error) string {
	var appErr *shared.AppError
	if errors.As(err, &appErr) {
		switch appErr.Code {
		case shared.CodeValidationError, shared.CodeNotFound, shared.CodeInternalError:
			return appErr.Code
		}
	}
	return shared.CodeInternalError
}

func (s *Service) buildSnapshotDeliveryTx(ctx context.Context, tx *sql.Tx, workspaceID, spaceID uuid.UUID, actor secid.Actor, pack *ContextPack, requestedVersion *int64) (*AgentPackDeliveryDTO, error) {
	targetVersion := pack.CurrentSnapshotVersion
	if requestedVersion != nil && *requestedVersion > 0 {
		targetVersion = *requestedVersion
	}
	if targetVersion <= 0 {
		return nil, shared.NewNotFoundError("Context pack not found")
	}

	var ver ContextPackVersion
	err := tx.QueryRowContext(ctx, `
		SELECT id, snapshot_version, graph_version, space_version, authority_epoch,
		       sync_revision, completeness_state, canonical_snapshot_digest,
		       payload_jsonb::text, token_estimate_jsonb::text
		  FROM context_pack_versions
		 WHERE pack_id = $1 AND context_space_id = $2 AND snapshot_version = $3
	`, pack.ID, spaceID, targetVersion).Scan(
		&ver.ID, &ver.SnapshotVersion, &ver.GraphVersion, &ver.SpaceVersion,
		&ver.AuthorityEpoch, &ver.SyncRevision, &ver.CompletenessState,
		&ver.CanonicalSnapshotDigest, &ver.PayloadJSONB, &ver.TokenEstimateJSONB,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, shared.NewNotFoundError("Context pack not found")
	}
	if err != nil {
		return nil, err
	}

	var canonical CanonicalPayload
	if err := json.Unmarshal([]byte(ver.PayloadJSONB), &canonical); err != nil {
		return nil, err
	}

	var allowedFn func(nodeID, directiveID uuid.UUID) bool
	if actor.Type == secid.ActorAdmin {
		allowedFn = func(_, _ uuid.UUID) bool { return true }
	} else {
		grants, gErr := loadActorGrantsTx(ctx, tx, workspaceID, spaceID, actor)
		if gErr != nil {
			return nil, gErr
		}
		baseAllow := actor.HasCapability(string(CapPackRead))
		allowedFn = func(nodeID, directiveID uuid.UUID) bool {
			d := directiveID
			return access.ResolveEffect(baseAllow, grants, spaceID, &d, nodeID)
		}
	}

	projected, directives, filtered := projectPayload(canonical, allowedFn)
	if len(projected.Items) == 0 {
		return nil, shared.NewNotFoundError("Context pack not found")
	}

	var tok TokenEstimateDTO
	if !filtered && ver.TokenEstimateJSONB != "" {
		_ = json.Unmarshal([]byte(ver.TokenEstimateJSONB), &tok)
	}
	if filtered || tok.EstimationMethod == "" {
		tok = estimateProjectedTokens(projected)
	}

	_, deliveryDigest := CanonicalDigest(deliveryDigestInput{
		Mode:                 ModeSnapshot,
		CompletenessState:    ver.CompletenessState,
		Filtered:             filtered,
		GraphVersion:         ver.GraphVersion,
		SpaceVersion:         ver.SpaceVersion,
		Directives:           directives,
		Items:                projected.Items,
		MandatoryConstraints: projected.MandatoryConstraints,
		Relationships:        projected.Relationships,
		Assets:               projected.Assets,
		Blockers:             projected.Blockers,
		Conflicts:            projected.Conflicts,
		Warnings:             projected.Warnings,
	})

	snapDigest := ""
	if !filtered {
		snapDigest = ver.CanonicalSnapshotDigest
	}

	return &AgentPackDeliveryDTO{
		PackID:                  pack.ID.String(),
		PackKey:                 pack.PackKey,
		Name:                    pack.Name,
		Description:             pack.Description,
		Mode:                    ModeSnapshot,
		ContextSpaceID:          pack.ContextSpaceID.String(),
		GraphID:                 pack.GraphID.String(),
		SnapshotVersion:         ver.SnapshotVersion,
		GraphVersion:            ver.GraphVersion,
		SpaceVersion:            ver.SpaceVersion,
		AuthorityEpoch:          ver.AuthorityEpoch,
		SyncRevision:            ver.SyncRevision,
		CompletenessState:       ver.CompletenessState,
		Filtered:                filtered,
		CanonicalSnapshotDigest: snapDigest,
		DeliveryDigest:          deliveryDigest,
		Directives:              directives,
		Items:                   projected.Items,
		MandatoryConstraints:    projected.MandatoryConstraints,
		Relationships:           projected.Relationships,
		Assets:                  projected.Assets,
		Blockers:                projected.Blockers,
		Conflicts:               projected.Conflicts,
		Warnings:                projected.Warnings,
		TokenEstimate:           tok,
	}, nil
}

func (s *Service) buildLiveDeliveryTx(ctx context.Context, tx *sql.Tx, workspaceID, spaceID uuid.UUID, actor secid.Actor, pack *ContextPack) (*AgentPackDeliveryDTO, error) {
	var recipe Recipe
	_ = json.Unmarshal([]byte(pack.RecipeJSONB), &recipe)

	in, err := s.loadSpaceSnapshotInputs(ctx, tx, workspaceID, spaceID, actor)
	if err != nil {
		return nil, err
	}
	in.Recipe = recipe
	in.AcknowledgeTrunc = pack.CompletenessState == CompletenessIncompleteAcknowledged

	// Detect whether authorization grants hide any node in the graph that would
	// otherwise participate in this recipe. Resolve with actor's authSet first.
	res, err := Resolve(in)
	if err != nil {
		if errors.Is(err, ErrStartingNodeNotFound) || errors.Is(err, ErrEmptySnapshot) {
			return nil, shared.NewNotFoundError("Context pack not found")
		}
		return nil, mapResolveErr(err)
	}
	if len(res.Payload.Items) == 0 {
		return nil, shared.NewNotFoundError("Context pack not found")
	}

	filtered := false
	if in.AuthorizedNodeIDs != nil {
		// Compare against selected starting nodes and ensure no referenced node in
		// the resolved payload was unauthorized. Also run full-auth resolution to
		// detect whether any mandatory/dependency/relationship node was filtered out
		// without leaking any unauthorized identifier or count.
		fullIn := in
		fullIn.AuthorizedNodeIDs = nil
		if fullRes, fErr := Resolve(fullIn); fErr == nil {
			if len(fullRes.Payload.Items) != len(res.Payload.Items) ||
				len(fullRes.Payload.MandatoryConstraints) != len(res.Payload.MandatoryConstraints) ||
				len(fullRes.Payload.Relationships) != len(res.Payload.Relationships) ||
				len(fullRes.Payload.Assets) != len(res.Payload.Assets) ||
				len(fullRes.Payload.Blockers) != len(res.Payload.Blockers) ||
				len(fullRes.Payload.Conflicts) != len(res.Payload.Conflicts) {
				filtered = true
			}
		}
	}

	// Double-enforce cross-field projection on the resolved payload itself.
	projected, directives, projFiltered := projectPayload(res.Payload, func(nodeID, _ uuid.UUID) bool {
		if in.AuthorizedNodeIDs == nil {
			return true
		}
		return in.AuthorizedNodeIDs[nodeID]
	})
	if projFiltered {
		filtered = true
	}
	if len(projected.Items) == 0 {
		return nil, shared.NewNotFoundError("Context pack not found")
	}

	tok := res.TokenEstimate
	if filtered {
		tok = estimateProjectedTokens(projected)
	}

	_, deliveryDigest := CanonicalDigest(deliveryDigestInput{
		Mode:                 ModeLive,
		CompletenessState:    res.CompletenessState,
		Filtered:             filtered,
		GraphVersion:         in.GraphVersion,
		SpaceVersion:         in.SpaceVersion,
		Directives:           directives,
		Items:                projected.Items,
		MandatoryConstraints: projected.MandatoryConstraints,
		Relationships:        projected.Relationships,
		Assets:               projected.Assets,
		Blockers:             projected.Blockers,
		Conflicts:            projected.Conflicts,
		Warnings:             projected.Warnings,
	})

	return &AgentPackDeliveryDTO{
		PackID:               pack.ID.String(),
		PackKey:              pack.PackKey,
		Name:                 pack.Name,
		Description:          pack.Description,
		Mode:                 ModeLive,
		ContextSpaceID:       pack.ContextSpaceID.String(),
		GraphID:              pack.GraphID.String(),
		GraphVersion:         in.GraphVersion,
		SpaceVersion:         in.SpaceVersion,
		AuthorityEpoch:       in.AuthorityEpoch,
		SyncRevision:         in.SyncRevision,
		CompletenessState:    res.CompletenessState,
		Filtered:             filtered,
		DeliveryDigest:       deliveryDigest,
		Directives:           directives,
		Items:                projected.Items,
		MandatoryConstraints: projected.MandatoryConstraints,
		Relationships:        projected.Relationships,
		Assets:               projected.Assets,
		Blockers:             projected.Blockers,
		Conflicts:            projected.Conflicts,
		Warnings:             projected.Warnings,
		TokenEstimate:        tok,
	}, nil
}

// ProjectPayloadForDelivery applies the canonical fail-closed cross-field
// authorization projection used by both Context Pack retrieval and the Context Pipeline.
func ProjectPayloadForDelivery(src CanonicalPayload, allow func(nodeID, directiveID uuid.UUID) bool) (CanonicalPayload, []AgentDirectiveMetaDTO, bool) {
	return projectPayload(src, allow)
}

// projectPayload filters every field of a CanonicalPayload so no unauthorized
// node ID, directive name, relationship endpoint, blocker, asset, conflict,
// or warning can leak across fields.
func projectPayload(src CanonicalPayload, allow func(nodeID, directiveID uuid.UUID) bool) (CanonicalPayload, []AgentDirectiveMetaDTO, bool) {
	filtered := false
	allowedIDs := make(map[string]bool, len(src.Items))
	deniedIDs := make([]string, 0)
	dirMap := make(map[string]string)

	items := make([]ResolvedItemDTO, 0, len(src.Items))
	for _, it := range src.Items {
		nid, nErr := uuid.Parse(it.NodeID)
		did, dErr := uuid.Parse(it.DirectiveID)
		if nErr != nil || dErr != nil || !allow(nid, did) {
			filtered = true
			deniedIDs = append(deniedIDs, it.NodeID)
			continue
		}
		allowedIDs[it.NodeID] = true
		dirMap[it.DirectiveID] = it.DirectiveName
		items = append(items, it)
	}

	constraints := make([]ConstraintDTO, 0, len(src.MandatoryConstraints))
	for _, c := range src.MandatoryConstraints {
		if !allowedIDs[c.NodeID] {
			filtered = true
			continue
		}
		constraints = append(constraints, c)
	}

	rels := make([]ResolvedRelDTO, 0, len(src.Relationships))
	for _, r := range src.Relationships {
		if !allowedIDs[r.SourceNodeID] || !allowedIDs[r.TargetNodeID] {
			filtered = true
			continue
		}
		rels = append(rels, r)
	}

	assets := make([]ResolvedAssetDTO, 0, len(src.Assets))
	for _, a := range src.Assets {
		if !allowedIDs[a.NodeID] {
			filtered = true
			continue
		}
		assets = append(assets, a)
	}

	blockers := make([]BlockerDTO, 0, len(src.Blockers))
	for _, b := range src.Blockers {
		if !allowedIDs[b.SourceNodeID] || !allowedIDs[b.TargetNodeID] {
			filtered = true
			deniedIDs = append(deniedIDs, b.SourceNodeID, b.TargetNodeID)
			continue
		}
		blockers = append(blockers, b)
	}

	conflicts := make([]ConflictDTO, 0, len(src.Conflicts))
	for _, cf := range src.Conflicts {
		if !allowedIDs[cf.NodeAID] || !allowedIDs[cf.NodeBID] {
			filtered = true
			continue
		}
		conflicts = append(conflicts, cf)
	}

	warnings := make([]string, 0, len(src.Warnings))
	for _, w := range src.Warnings {
		leaked := false
		for _, badID := range deniedIDs {
			if badID != "" && strings.Contains(w, badID) {
				leaked = true
				break
			}
		}
		if leaked {
			filtered = true
			continue
		}
		warnings = append(warnings, w)
	}

	directives := make([]AgentDirectiveMetaDTO, 0, len(dirMap))
	for did, dname := range dirMap {
		directives = append(directives, AgentDirectiveMetaDTO{
			DirectiveID:   did,
			DirectiveName: dname,
		})
	}
	sort.Slice(directives, func(i, j int) bool {
		return directives[i].DirectiveID < directives[j].DirectiveID
	})

	// Build surviving relationship ID set after authorization projection.
	allowedRelIDs := make(map[string]bool, len(rels))
	for _, r := range rels {
		allowedRelIDs[r.RelationshipID] = true
	}

	// Clear ViaParentID / ViaRelationshipID independently whenever their
	// referenced node or relationship did not survive authorization projection.
	for i := range items {
		if items[i].ViaParentID != nil && !allowedIDs[*items[i].ViaParentID] {
			items[i].ViaParentID = nil
			filtered = true
		}
		if items[i].ViaRelationshipID != nil && !allowedRelIDs[*items[i].ViaRelationshipID] {
			items[i].ViaRelationshipID = nil
			filtered = true
		}
	}

	return CanonicalPayload{
		CompletenessState:    src.CompletenessState,
		MandatoryConstraints: constraints,
		Items:                items,
		Relationships:        rels,
		Assets:               assets,
		Blockers:             blockers,
		Conflicts:            conflicts,
		Warnings:             warnings,
	}, directives, filtered
}

func estimateProjectedTokens(p CanonicalPayload) TokenEstimateDTO {
	mandatoryChars := 0
	optionalChars := 0
	for _, it := range p.Items {
		b, _ := json.Marshal(it.ContentDoc)
		if it.Mandatory {
			mandatoryChars += len(b)
		} else {
			optionalChars += len(b)
		}
	}
	return TokenEstimateDTO{
		EstimatedTotalTokens:   (mandatoryChars + optionalChars) / 4,
		MandatoryTokenEstimate: mandatoryChars / 4,
		OptionalTokenEstimate:  optionalChars / 4,
		EstimationMethod:       EstimatorMethod,
		EstimatorVersion:       EstimatorVersion,
		IsExact:                false,
	}
}
