package contextpacks

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"hash/fnv"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/shared"
)

// workspaceLockNamespace isolates Context Pack advisory lock keys from other
// PostgreSQL advisory locks in Referenzo.
const workspaceLockNamespace uint64 = 0x52465a5f5041434b // "RFZ_PACK"

// WorkspaceAdvisoryLockKey derives a deterministic signed 64-bit PostgreSQL
// session-level advisory lock key scoped to a single Workspace ID.
func WorkspaceAdvisoryLockKey(workspaceID uuid.UUID) int64 {
	h := fnv.New64a()
	var ns [8]byte
	for i := 0; i < 8; i++ {
		ns[i] = byte(workspaceLockNamespace >> (8 * i))
	}
	_, _ = h.Write(ns[:])
	_, _ = h.Write(workspaceID[:])
	return int64(h.Sum64())
}

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) Create(ctx context.Context, pack *ContextPack) error {
	if pack == nil {
		return errors.New("context pack is nil")
	}
	if pack.ID == uuid.Nil {
		pack.ID = shared.NewID()
	}
	if pack.Mode == "" {
		pack.Mode = ModeSnapshot
	}
	if pack.Status == "" {
		pack.Status = StatusActive
	}
	if pack.CompletenessState == "" {
		pack.CompletenessState = CompletenessComplete
	}
	if pack.ConfigVersion == 0 {
		pack.ConfigVersion = 1
	}
	if pack.RecipeVersion == 0 {
		pack.RecipeVersion = 1
	}
	if pack.RecipeJSONB == "" {
		pack.RecipeJSONB = "{}"
	}
	err := r.DB.WithContext(ctx).Create(pack).Error
	if err != nil && shared.IsUniqueViolation(err) {
		return ErrKeyConflict
	}
	return err
}

func (r *Repository) GetByID(ctx context.Context, workspaceID, spaceID, packID uuid.UUID) (*ContextPack, error) {
	var pack ContextPack
	err := r.DB.WithContext(ctx).
		Where("id = ? AND workspace_id = ? AND context_space_id = ?", packID, workspaceID, spaceID).
		First(&pack).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &pack, nil
}

func (r *Repository) GetByKey(ctx context.Context, workspaceID uuid.UUID, packKey string) (*ContextPack, error) {
	var pack ContextPack
	err := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND pack_key = ?", workspaceID, packKey).
		First(&pack).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &pack, nil
}

func (r *Repository) UpdateConfig(ctx context.Context, in UpdateConfigInput) (*ContextPack, error) {
	updates := map[string]any{
		"config_version": gorm.Expr("config_version + 1"),
		"updated_at":     in.UpdatedAt.UTC(),
	}
	if in.Name != nil {
		updates["name"] = *in.Name
	}
	if in.Description != nil {
		updates["description"] = *in.Description
	}
	if in.Mode != nil {
		updates["mode"] = *in.Mode
	}
	if in.RecipeJSONB != nil {
		updates["recipe_jsonb"] = *in.RecipeJSONB
		updates["recipe_version"] = gorm.Expr("recipe_version + 1")
	}

	res := r.DB.WithContext(ctx).
		Model(&ContextPack{}).
		Where("id = ? AND context_space_id = ? AND config_version = ? AND status = ?",
			in.PackID, in.ContextSpaceID, in.BaseConfigVersion, StatusActive).
		Updates(updates)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		var existing ContextPack
		err := r.DB.WithContext(ctx).
			Where("id = ? AND context_space_id = ?", in.PackID, in.ContextSpaceID).
			First(&existing).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		if err != nil {
			return nil, err
		}
		if existing.Status == StatusArchived {
			return nil, ErrArchived
		}
		return nil, ErrConfigVersionConflict
	}

	var updated ContextPack
	if err := r.DB.WithContext(ctx).
		Where("id = ? AND context_space_id = ?", in.PackID, in.ContextSpaceID).
		First(&updated).Error; err != nil {
		return nil, err
	}
	return &updated, nil
}

func (r *Repository) Archive(ctx context.Context, workspaceID, spaceID, packID uuid.UUID, now time.Time) (*ContextPack, error) {
	ts := now.UTC()
	res := r.DB.WithContext(ctx).
		Model(&ContextPack{}).
		Where("id = ? AND workspace_id = ? AND context_space_id = ? AND status = ?",
			packID, workspaceID, spaceID, StatusActive).
		Updates(map[string]any{
			"status":         StatusArchived,
			"archived_at":    ts,
			"updated_at":     ts,
			"config_version": gorm.Expr("config_version + 1"),
		})
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		pack, err := r.GetByID(ctx, workspaceID, spaceID, packID)
		if err != nil {
			return nil, err
		}
		if pack.Status == StatusArchived {
			return nil, ErrArchived
		}
	}
	return r.GetByID(ctx, workspaceID, spaceID, packID)
}

func (r *Repository) Restore(ctx context.Context, workspaceID, spaceID, packID uuid.UUID, now time.Time) (*ContextPack, error) {
	ts := now.UTC()
	res := r.DB.WithContext(ctx).
		Model(&ContextPack{}).
		Where("id = ? AND workspace_id = ? AND context_space_id = ? AND status = ?",
			packID, workspaceID, spaceID, StatusArchived).
		Updates(map[string]any{
			"status":         StatusActive,
			"archived_at":    nil,
			"updated_at":     ts,
			"config_version": gorm.Expr("config_version + 1"),
		})
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		if _, err := r.GetByID(ctx, workspaceID, spaceID, packID); err != nil {
			return nil, err
		}
	}
	return r.GetByID(ctx, workspaceID, spaceID, packID)
}

// CreateSnapshotAtomic persists an immutable ContextPackVersion and all four
// normalized reference tables following Specification v2.2 §1 and §3:
//  1. Acquire a dedicated *sql.Conn.
//  2. Acquire the session-level pg_advisory_lock OUTSIDE any transaction.
//  3. BEGIN ISOLATION LEVEL REPEATABLE READ so the MVCC snapshot is strictly
//     established AFTER the advisory lock is held.
//  4. Read space_version & graph_version from that exact MVCC snapshot.
//  5. Atomically increment context_packs.current_snapshot_version (row-locked).
//  6. Insert context_pack_versions + node, relationship, asset & directive refs.
//  7. COMMIT and release pg_advisory_unlock in defer.
//
// Pre-sync values stay authority_epoch = 1 and sync_revision = 0 per WP-1 scope.
func (r *Repository) CreateSnapshotAtomic(ctx context.Context, in CreateSnapshotInput) (*ContextPackVersion, error) {
	if len(in.NodeRefs) == 0 {
		return nil, ErrEmptySnapshot
	}
	if in.CompletenessState == "" {
		in.CompletenessState = CompletenessComplete
	}
	if in.TokenEstimateJSONB == "" {
		in.TokenEstimateJSONB = "{}"
	}
	if in.PayloadJSONB == "" {
		in.PayloadJSONB = "{}"
	}

	sqlDB, err := r.DB.DB()
	if err != nil {
		return nil, fmt.Errorf("unwrap sql.DB: %w", err)
	}

	conn, err := sqlDB.Conn(ctx)
	if err != nil {
		return nil, fmt.Errorf("acquire dedicated db connection: %w", err)
	}
	defer conn.Close()

	lockKey := WorkspaceAdvisoryLockKey(in.WorkspaceID)
	if _, err := conn.ExecContext(ctx, "SELECT pg_advisory_lock($1)", lockKey); err != nil {
		return nil, fmt.Errorf("acquire workspace advisory lock: %w", err)
	}
	defer func() {
		_, _ = conn.ExecContext(context.Background(), "SELECT pg_advisory_unlock($1)", lockKey)
	}()

	tx, err := conn.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return nil, fmt.Errorf("begin repeatable read snapshot transaction: %w", err)
	}
	committed := false
	defer func() {
		if !committed {
			_ = tx.Rollback()
		}
	}()

	// Read graph_version and space_version from the single MVCC snapshot.
	var graphVersion, spaceVersion int64
	if err := tx.QueryRowContext(ctx, `
		SELECT cg.graph_version, cs.space_version
		  FROM context_graphs cg
		  JOIN context_spaces cs ON cs.id = cg.context_space_id AND cs.workspace_id = cg.workspace_id
		 WHERE cg.workspace_id = $1 AND cg.context_space_id = $2 AND cg.id = $3
	`, in.WorkspaceID, in.ContextSpaceID, in.GraphID).Scan(&graphVersion, &spaceVersion); err != nil {
		return nil, fmt.Errorf("read snapshot graph/space version: %w", err)
	}

	// Atomically allocate snapshot_version from the Pack row counter.
	now := time.Now().UTC()
	var allocatedVersion int64
	var status string
	err = tx.QueryRowContext(ctx, `
		UPDATE context_packs
		   SET current_snapshot_version = current_snapshot_version + 1,
		       completeness_state = $4,
		       updated_at = $5
		 WHERE id = $1 AND workspace_id = $2 AND context_space_id = $3 AND graph_id = $6 AND status = 'active'
		 RETURNING current_snapshot_version, status
	`, in.PackID, in.WorkspaceID, in.ContextSpaceID, string(in.CompletenessState), now, in.GraphID).
		Scan(&allocatedVersion, &status)
	if errors.Is(err, sql.ErrNoRows) {
		var existingStatus string
		checkErr := tx.QueryRowContext(ctx, `
			SELECT status FROM context_packs
			 WHERE id = $1 AND workspace_id = $2 AND context_space_id = $3 AND graph_id = $4
		`, in.PackID, in.WorkspaceID, in.ContextSpaceID, in.GraphID).Scan(&existingStatus)
		if errors.Is(checkErr, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		if existingStatus == string(StatusArchived) {
			return nil, ErrArchived
		}
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("allocate snapshot version: %w", err)
	}

	ver := &ContextPackVersion{
		ID:                      shared.NewID(),
		PackID:                  in.PackID,
		ContextSpaceID:          in.ContextSpaceID,
		GraphID:                 in.GraphID,
		SnapshotVersion:         allocatedVersion,
		GraphVersion:            graphVersion,
		SpaceVersion:            spaceVersion,
		AuthorityEpoch:          1,
		SyncRevision:            0,
		CompletenessState:       in.CompletenessState,
		CanonicalSnapshotDigest: in.CanonicalSnapshotDigest,
		PayloadJSONB:            in.PayloadJSONB,
		TokenEstimateJSONB:      in.TokenEstimateJSONB,
		CreatedBy:               in.CreatedBy,
		CreatedAt:               now,
	}

	if _, err := tx.ExecContext(ctx, `
		INSERT INTO context_pack_versions (
			id, pack_id, context_space_id, graph_id, snapshot_version,
			graph_version, space_version, authority_epoch, sync_revision,
			completeness_state, canonical_snapshot_digest, payload_jsonb,
			token_estimate_jsonb, created_by, created_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15)
	`, ver.ID, ver.PackID, ver.ContextSpaceID, ver.GraphID, ver.SnapshotVersion,
		ver.GraphVersion, ver.SpaceVersion, ver.AuthorityEpoch, ver.SyncRevision,
		string(ver.CompletenessState), ver.CanonicalSnapshotDigest, ver.PayloadJSONB,
		ver.TokenEstimateJSONB, ver.CreatedBy, ver.CreatedAt); err != nil {
		return nil, fmt.Errorf("insert context_pack_version: %w", err)
	}

	for i := range in.NodeRefs {
		ref := &in.NodeRefs[i]
		ref.PackVersionID = ver.ID
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_node_refs (
				pack_version_id, context_space_id, graph_id, directive_id, node_id,
				saved_node_version, saved_content_hash, saved_status,
				saved_verification_state, selection_reason, via_relationship_id, depth
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
		`, ref.PackVersionID, ref.ContextSpaceID, ref.GraphID, ref.DirectiveID, ref.NodeID,
			ref.SavedNodeVersion, ref.SavedContentHash, ref.SavedStatus,
			ref.SavedVerificationState, ref.SelectionReason, ref.ViaRelationshipID, ref.Depth); err != nil {
			return nil, fmt.Errorf("insert context_pack_node_ref: %w", err)
		}
	}

	for i := range in.RelationshipRefs {
		ref := &in.RelationshipRefs[i]
		ref.PackVersionID = ver.ID
		if ref.SavedStatus == "" {
			ref.SavedStatus = "active"
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_relationship_refs (
				pack_version_id, context_space_id, graph_id, relationship_id,
				source_node_id, target_node_id, relationship_type,
				saved_relationship_version, saved_status
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
		`, ref.PackVersionID, ref.ContextSpaceID, ref.GraphID, ref.RelationshipID,
			ref.SourceNodeID, ref.TargetNodeID, ref.RelationshipType,
			ref.SavedRelationshipVersion, ref.SavedStatus); err != nil {
			return nil, fmt.Errorf("insert context_pack_relationship_ref: %w", err)
		}
	}

	for i := range in.AssetRefs {
		ref := &in.AssetRefs[i]
		ref.PackVersionID = ver.ID
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_asset_refs (
				pack_version_id, context_space_id, graph_id, asset_id, node_id,
				component_id, saved_asset_version, saved_sha256_checksum, saved_status
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
		`, ref.PackVersionID, ref.ContextSpaceID, ref.GraphID, ref.AssetID, ref.NodeID,
			ref.ComponentID, ref.SavedAssetVersion, ref.SavedSHA256Checksum, ref.SavedStatus); err != nil {
			return nil, fmt.Errorf("insert context_pack_asset_ref: %w", err)
		}
	}

	for i := range in.DirectiveRefs {
		ref := &in.DirectiveRefs[i]
		ref.PackVersionID = ver.ID
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO context_pack_directive_refs (
				pack_version_id, context_space_id, graph_id, directive_id,
				saved_directive_version, saved_directive_status
			) VALUES ($1,$2,$3,$4,$5,$6)
		`, ref.PackVersionID, ref.ContextSpaceID, ref.GraphID, ref.DirectiveID,
			ref.SavedDirectiveVersion, ref.SavedDirectiveStatus); err != nil {
			return nil, fmt.Errorf("insert context_pack_directive_ref: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit context pack snapshot: %w", err)
	}
	committed = true
	return ver, nil
}

func (r *Repository) ListSnapshotVersions(ctx context.Context, spaceID, packID uuid.UUID) ([]ContextPackVersion, error) {
	var out []ContextPackVersion
	err := r.DB.WithContext(ctx).
		Where("context_space_id = ? AND pack_id = ?", spaceID, packID).
		Order("snapshot_version ASC").
		Find(&out).Error
	return out, err
}
