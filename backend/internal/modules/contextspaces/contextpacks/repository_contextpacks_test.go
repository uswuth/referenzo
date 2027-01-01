package contextpacks_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/platform/database"
	"referenzo/backend/internal/platform/testdb"
	"referenzo/backend/internal/shared"
)

type fixture struct {
	db      *gorm.DB
	repo    *contextpacks.Repository
	userID  uuid.UUID
	wsA     uuid.UUID
	wsB     uuid.UUID
	spaceA1 uuid.UUID
	graphA1 uuid.UUID
	spaceA2 uuid.UUID
	graphA2 uuid.UUID
	spaceB1 uuid.UUID
	graphB1 uuid.UUID
	dirA1a  uuid.UUID
	nodeA1a uuid.UUID
	dirA1b  uuid.UUID
	nodeA1b uuid.UUID
	nodeA1c uuid.UUID
	dirA2   uuid.UUID
	nodeA2  uuid.UUID
	relA1   uuid.UUID
	assetA1 uuid.UUID
	assetA2 uuid.UUID
}

func setupFixture(t *testing.T) *fixture {
	t.Helper()
	db := testdb.Open(t)
	if err := database.ApplyContextPacksSchema(db); err != nil {
		t.Fatalf("apply context packs schema: %v", err)
	}
	// Idempotency check
	if err := database.ApplyContextPacksSchema(db); err != nil {
		t.Fatalf("re-apply context packs schema idempotently: %v", err)
	}

	now := time.Now().UTC()
	f := &fixture{
		db:      db,
		repo:    &contextpacks.Repository{DB: db},
		userID:  shared.NewID(),
		wsA:     shared.NewID(),
		wsB:     shared.NewID(),
		spaceA1: shared.NewID(),
		graphA1: shared.NewID(),
		spaceA2: shared.NewID(),
		graphA2: shared.NewID(),
		spaceB1: shared.NewID(),
		graphB1: shared.NewID(),
		dirA1a:  shared.NewID(),
		nodeA1a: shared.NewID(),
		dirA1b:  shared.NewID(),
		nodeA1b: shared.NewID(),
		nodeA1c: shared.NewID(),
		dirA2:   shared.NewID(),
		nodeA2:  shared.NewID(),
		relA1:   shared.NewID(),
		assetA1: shared.NewID(),
		assetA2: shared.NewID(),
	}

	tag := f.userID.String()[24:]
	exec := func(sql string, args ...any) {
		t.Helper()
		if err := db.Exec(sql, args...).Error; err != nil {
			t.Fatalf("fixture exec failed (%s): %v", sql, err)
		}
	}

	// Users & Workspaces
	exec(`INSERT INTO users (id, status, credentials_version, created_at, updated_at) VALUES (?, 'active', 1, ?, ?)`, f.userID, now, now)
	exec(`INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at) VALUES (?, 'WS A', ?, '', ?, ?, ?)`, f.wsA, "ws-a-"+tag, f.userID, now, now)
	exec(`INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at) VALUES (?, 'WS B', ?, '', ?, ?, ?)`, f.wsB, "ws-b-"+tag, f.userID, now, now)

	// Spaces & Graphs
	for _, s := range []struct {
		ws, sp, g uuid.UUID
		slug      string
	}{
		{f.wsA, f.spaceA1, f.graphA1, "sp-a1-" + tag},
		{f.wsA, f.spaceA2, f.graphA2, "sp-a2-" + tag},
		{f.wsB, f.spaceB1, f.graphB1, "sp-b1-" + tag},
	} {
		exec(`INSERT INTO context_spaces (id, workspace_id, name, slug, description, status, space_version, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, '', 'active', 1, ?, ?, ?)`,
			s.sp, s.ws, s.slug, s.slug, f.userID, now, now)
		exec(`INSERT INTO context_graphs (id, workspace_id, context_space_id, graph_version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`,
			s.g, s.ws, s.sp, now, now)
	}

	// Directives & Master Nodes (using deferred FK transaction)
	err := db.Transaction(func(tx *gorm.DB) error {
		insertDirAndMaster := func(sp, g, dir, master uuid.UUID, slug string) error {
			if err := tx.Exec(`INSERT INTO context_directives (id, context_space_id, graph_id, master_node_id, master_node_is_master, name, slug, description, directive_version, status, created_by, created_by_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, true, ?, ?, '', 1, 'active', ?, 'admin', ?, ?)`,
				dir, sp, g, master, slug, slug, f.userID, now, now).Error; err != nil {
				return err
			}
			return tx.Exec(`INSERT INTO context_nodes (id, context_space_id, graph_id, directive_id, path, name, slug, node_type, summary, description, content_doc, content_schema_version, content_hash, is_master_node, inheritance_policy, verification_state, status, node_version, position_x, position_y, created_by, created_by_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, 'documentation', '', '', '{"components":[]}'::jsonb, 1, 'hash-master', true, 'always_inherit', 'verified', 'active', 1, 0, 0, ?, 'admin', ?, ?)`,
				master, sp, g, dir, "/"+slug, slug, slug, f.userID, now, now).Error
		}
		if err := insertDirAndMaster(f.spaceA1, f.graphA1, f.dirA1a, f.nodeA1a, "dir-a1a-"+tag); err != nil {
			return err
		}
		if err := insertDirAndMaster(f.spaceA1, f.graphA1, f.dirA1b, f.nodeA1b, "dir-a1b-"+tag); err != nil {
			return err
		}
		if err := insertDirAndMaster(f.spaceA2, f.graphA2, f.dirA2, f.nodeA2, "dir-a2-"+tag); err != nil {
			return err
		}
		return tx.Exec(`INSERT INTO context_nodes (id, context_space_id, graph_id, directive_id, parent_id, path, name, slug, node_type, summary, description, content_doc, content_schema_version, content_hash, is_master_node, inheritance_policy, verification_state, status, node_version, position_x, position_y, created_by, created_by_type, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, 'Child C', ?, 'requirement', '', '', '{"components":[]}'::jsonb, 1, 'hash-c', false, 'contextual', 'draft', 'active', 1, 100, 100, ?, 'admin', ?, ?)`,
			f.nodeA1c, f.spaceA1, f.graphA1, f.dirA1a, f.nodeA1a, "/node-c-"+tag, "node-c-"+tag, f.userID, now, now).Error
	})
	if err != nil {
		t.Fatalf("seed directives/nodes: %v", err)
	}

	// Cross-Directive semantic relationship inside Space A1: nodeA1a -> nodeA1b
	exec(`INSERT INTO context_relationships (id, context_space_id, graph_id, source_node_id, target_node_id, relationship_type, label, metadata, relationship_version, created_by, created_by_type, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, 'depends_on', 'requires', '{}'::jsonb, 1, ?, 'admin', ?, ?)`,
		f.relA1, f.spaceA1, f.graphA1, f.nodeA1a, f.nodeA1b, f.userID, now, now)

	// Assets (A1 in Space A1, A2 in Space A2)
	exec(`INSERT INTO context_assets (id, context_space_id, storage_key, file_name, mime_type, byte_size, sha256_checksum, asset_version, status, created_by, created_by_type, created_at, updated_at)
		VALUES (?, ?, ?, 'spec.png', 'image/png', 100, 'sha256:aaa', 1, 'active', ?, 'admin', ?, ?)`,
		f.assetA1, f.spaceA1, "key-a1-"+tag, f.userID, now, now)
	exec(`INSERT INTO context_assets (id, context_space_id, storage_key, file_name, mime_type, byte_size, sha256_checksum, asset_version, status, created_by, created_by_type, created_at, updated_at)
		VALUES (?, ?, ?, 'other.png', 'image/png', 100, 'sha256:bbb', 1, 'active', ?, 'admin', ?, ?)`,
		f.assetA2, f.spaceA2, "key-a2-"+tag, f.userID, now, now)

	// Cleanup in reverse dependency order (temporarily bypass immutable trigger on test rows only via rollback-safe cleanup)
	t.Cleanup(func() {
		_ = db.Exec(`DELETE FROM workspaces WHERE id IN (?, ?)`, f.wsA, f.wsB).Error
	})
	return f
}

func (f *fixture) createPack(t *testing.T, key string) *contextpacks.ContextPack {
	t.Helper()
	now := time.Now().UTC()
	p := &contextpacks.ContextPack{
		WorkspaceID:    f.wsA,
		ContextSpaceID: f.spaceA1,
		GraphID:        f.graphA1,
		PackKey:        key,
		Name:           "Pack " + key,
		Mode:           contextpacks.ModeSnapshot,
		Status:         contextpacks.StatusActive,
		CreatedBy:      f.userID,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := f.repo.Create(context.Background(), p); err != nil {
		t.Fatalf("create pack %s: %v", key, err)
	}
	return p
}

func (f *fixture) validSnapshotInput(pack *contextpacks.ContextPack) contextpacks.CreateSnapshotInput {
	return contextpacks.CreateSnapshotInput{
		PackID:                  pack.ID,
		WorkspaceID:             f.wsA,
		ContextSpaceID:          f.spaceA1,
		GraphID:                 f.graphA1,
		CompletenessState:       contextpacks.CompletenessComplete,
		CanonicalSnapshotDigest: "sha256:deadbeef",
		PayloadJSONB:            `{"items":[]}`,
		TokenEstimateJSONB:      `{"estimated_total_tokens":42,"is_exact":false}`,
		CreatedBy:               f.userID,
		NodeRefs: []contextpacks.ContextPackNodeRef{
			{
				ContextSpaceID:         f.spaceA1,
				GraphID:                f.graphA1,
				DirectiveID:            f.dirA1a,
				NodeID:                 f.nodeA1a,
				SavedNodeVersion:       1,
				SavedContentHash:       "hash-master",
				SavedStatus:            "active",
				SavedVerificationState: "verified",
				SelectionReason:        "selected",
				Depth:                  0,
			},
			{
				ContextSpaceID:         f.spaceA1,
				GraphID:                f.graphA1,
				DirectiveID:            f.dirA1b,
				NodeID:                 f.nodeA1b,
				SavedNodeVersion:       1,
				SavedContentHash:       "hash-master",
				SavedStatus:            "active",
				SavedVerificationState: "verified",
				SelectionReason:        "dependency_depends_on",
				ViaRelationshipID:      &f.relA1,
				Depth:                  1,
			},
			{
				ContextSpaceID:         f.spaceA1,
				GraphID:                f.graphA1,
				DirectiveID:            f.dirA1a,
				NodeID:                 f.nodeA1c,
				SavedNodeVersion:       1,
				SavedContentHash:       "hash-c",
				SavedStatus:            "active",
				SavedVerificationState: "draft",
				SelectionReason:        "optional_included",
				Depth:                  1,
			},
		},
		RelationshipRefs: []contextpacks.ContextPackRelationshipRef{
			{
				ContextSpaceID:           f.spaceA1,
				GraphID:                  f.graphA1,
				RelationshipID:           f.relA1,
				SourceNodeID:             f.nodeA1a,
				TargetNodeID:             f.nodeA1b,
				RelationshipType:         "depends_on",
				SavedRelationshipVersion: 1,
				SavedStatus:              "active",
			},
		},
		AssetRefs: []contextpacks.ContextPackAssetRef{
			{
				ContextSpaceID:      f.spaceA1,
				GraphID:             f.graphA1,
				AssetID:             f.assetA1,
				NodeID:              f.nodeA1a,
				ComponentID:         shared.NewID(),
				SavedAssetVersion:   1,
				SavedSHA256Checksum: "sha256:aaa",
				SavedStatus:         "active",
			},
		},
		DirectiveRefs: []contextpacks.ContextPackDirectiveRef{
			{
				ContextSpaceID:        f.spaceA1,
				GraphID:               f.graphA1,
				DirectiveID:           f.dirA1a,
				SavedDirectiveVersion: 1,
				SavedDirectiveStatus:  "active",
			},
			{
				ContextSpaceID:        f.spaceA1,
				GraphID:               f.graphA1,
				DirectiveID:           f.dirA1b,
				SavedDirectiveVersion: 1,
				SavedDirectiveStatus:  "active",
			},
		},
	}
}

func TestContextPacks_CrossSpaceAndCrossWorkspaceRejected(t *testing.T) {
	f := setupFixture(t)
	now := time.Now().UTC()

	// Wrong Space/Graph mismatch (wsA + spaceA1 + graphA2)
	err := f.repo.Create(context.Background(), &contextpacks.ContextPack{
		WorkspaceID:    f.wsA,
		ContextSpaceID: f.spaceA1,
		GraphID:        f.graphA2,
		PackKey:        "cp_bad_graph_" + shared.NewID().String()[:6],
		Name:           "Bad Graph",
		CreatedBy:      f.userID,
		CreatedAt:      now,
		UpdatedAt:      now,
	})
	if err == nil {
		t.Fatal("expected PostgreSQL composite FK to reject mismatched space/graph")
	}

	// Wrong Workspace/Space mismatch (wsB + spaceA1 + graphA1)
	err = f.repo.Create(context.Background(), &contextpacks.ContextPack{
		WorkspaceID:    f.wsB,
		ContextSpaceID: f.spaceA1,
		GraphID:        f.graphA1,
		PackKey:        "cp_bad_ws_" + shared.NewID().String()[:6],
		Name:           "Bad WS",
		CreatedBy:      f.userID,
		CreatedAt:      now,
		UpdatedAt:      now,
	})
	if err == nil {
		t.Fatal("expected PostgreSQL composite FK to reject cross-workspace space reference")
	}
}

func TestContextPacks_CrossDirectiveSnapshotAndEndpointIntegrity(t *testing.T) {
	f := setupFixture(t)
	ctx := context.Background()
	pack := f.createPack(t, "cp_valid_"+shared.NewID().String()[:6])

	// Valid cross-directive snapshot succeeds atomically.
	ver, err := f.repo.CreateSnapshotAtomic(ctx, f.validSnapshotInput(pack))
	if err != nil {
		t.Fatalf("expected valid cross-directive snapshot to succeed: %v", err)
	}
	if ver.SnapshotVersion != 1 || ver.SyncRevision != 0 || ver.AuthorityEpoch != 1 {
		t.Fatalf("unexpected snapshot metadata: %+v", ver)
	}

	// Mismatched relationship endpoints (relA1 connects A1a->A1b, NOT A1a->A1c) MUST fail at DB level.
	badRel := f.validSnapshotInput(pack)
	badRel.RelationshipRefs[0].TargetNodeID = f.nodeA1c
	if _, err := f.repo.CreateSnapshotAtomic(ctx, badRel); err == nil {
		t.Fatal("expected PostgreSQL composite FK uq_rel_graph_id_endpoints to reject mismatched relationship endpoints")
	}

	// Invalid cross-space asset MUST fail AND roll back current_snapshot_version cleanly!
	badAsset := f.validSnapshotInput(pack)
	badAsset.AssetRefs[0].AssetID = f.assetA2
	if _, err := f.repo.CreateSnapshotAtomic(ctx, badAsset); err == nil {
		t.Fatal("expected PostgreSQL composite FK to reject cross-space asset reference")
	}

	// Verify rollback prevented partial write AND did NOT bump current_snapshot_version past 1.
	reloaded, err := f.repo.GetByID(ctx, f.wsA, f.spaceA1, pack.ID)
	if err != nil {
		t.Fatalf("reload pack: %v", err)
	}
	if reloaded.CurrentSnapshotVersion != 1 {
		t.Fatalf("expected current_snapshot_version to remain 1 after failed rollbacks, got %d", reloaded.CurrentSnapshotVersion)
	}
	versions, err := f.repo.ListSnapshotVersions(ctx, f.spaceA1, pack.ID)
	if err != nil || len(versions) != 1 {
		t.Fatalf("expected exactly 1 persisted snapshot version, got %d (err=%v)", len(versions), err)
	}
}

func TestContextPacks_ConcurrentSnapshotVersionAllocation(t *testing.T) {
	f := setupFixture(t)
	ctx := context.Background()
	pack := f.createPack(t, "cp_conc_"+shared.NewID().String()[:6])

	const workers = 6
	var wg sync.WaitGroup
	errs := make(chan error, workers)
	gotVersions := make(chan int64, workers)

	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			in := f.validSnapshotInput(pack)
			in.CanonicalSnapshotDigest = fmt.Sprintf("sha256:conc-%d", idx)
			ver, err := f.repo.CreateSnapshotAtomic(ctx, in)
			if err != nil {
				errs <- err
				return
			}
			gotVersions <- ver.SnapshotVersion
		}(i)
	}
	wg.Wait()
	close(errs)
	close(gotVersions)

	for err := range errs {
		t.Fatalf("concurrent snapshot creation failed: %v", err)
	}
	seen := map[int64]bool{}
	for v := range gotVersions {
		if seen[v] {
			t.Fatalf("duplicate snapshot version allocated: %d", v)
		}
		seen[v] = true
	}
	if len(seen) != workers {
		t.Fatalf("expected %d unique snapshot versions, got %d", workers, len(seen))
	}
	for i := int64(1); i <= workers; i++ {
		if !seen[i] {
			t.Fatalf("missing sequential snapshot version %d", i)
		}
	}
}

func TestContextPacks_ImmutabilityRestrictAndLifecycle(t *testing.T) {
	f := setupFixture(t)
	ctx := context.Background()
	key := "cp_life_" + shared.NewID().String()[:6]
	pack := f.createPack(t, key)

	ver, err := f.repo.CreateSnapshotAtomic(ctx, f.validSnapshotInput(pack))
	if err != nil {
		t.Fatalf("create snapshot: %v", err)
	}

	// Immutable Pack scope trigger
	if err := f.db.Exec(`UPDATE context_packs SET context_space_id = ? WHERE id = ?`, f.spaceA2, pack.ID).Error; err == nil {
		t.Fatal("expected trigger to reject context_packs scope mutation")
	}

	// Immutable snapshot version trigger (UPDATE & DELETE)
	if err := f.db.Exec(`UPDATE context_pack_versions SET payload_jsonb = '{"tampered":true}'::jsonb WHERE id = ?`, ver.ID).Error; err == nil {
		t.Fatal("expected trigger to reject UPDATE on context_pack_versions")
	}
	if err := f.db.Exec(`DELETE FROM context_pack_versions WHERE id = ?`, ver.ID).Error; err == nil {
		t.Fatal("expected trigger to reject DELETE on context_pack_versions")
	}

	// ON DELETE RESTRICT protects snapshot-referenced entities from hard delete
	if err := f.db.Exec(`DELETE FROM context_nodes WHERE id = ?`, f.nodeA1c).Error; err == nil {
		t.Fatal("expected ON DELETE RESTRICT to block hard delete of snapshot-referenced node")
	}
	if err := f.db.Exec(`DELETE FROM context_relationships WHERE id = ?`, f.relA1).Error; err == nil {
		t.Fatal("expected ON DELETE RESTRICT to block hard delete of snapshot-referenced relationship")
	}
	if err := f.db.Exec(`DELETE FROM context_assets WHERE id = ?`, f.assetA1).Error; err == nil {
		t.Fatal("expected ON DELETE RESTRICT to block hard delete of snapshot-referenced asset")
	}

	// Archive preserves snapshots & blocks new snapshot writes & reserves pack_key
	if _, err := f.repo.Archive(ctx, f.wsA, f.spaceA1, pack.ID, time.Now().UTC()); err != nil {
		t.Fatalf("archive pack: %v", err)
	}
	if _, err := f.repo.CreateSnapshotAtomic(ctx, f.validSnapshotInput(pack)); !errors.Is(err, contextpacks.ErrArchived) {
		t.Fatalf("expected ErrArchived when snapshotting archived pack, got %v", err)
	}
	err = f.repo.Create(ctx, &contextpacks.ContextPack{
		WorkspaceID: f.wsA, ContextSpaceID: f.spaceA1, GraphID: f.graphA1,
		PackKey: key, Name: "Duplicate Key", CreatedBy: f.userID, CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC(),
	})
	if !errors.Is(err, contextpacks.ErrKeyConflict) {
		t.Fatalf("expected pack_key to stay reserved after archive, got %v", err)
	}

	// Restore preserves historical snapshot versions intact
	restored, err := f.repo.Restore(ctx, f.wsA, f.spaceA1, pack.ID, time.Now().UTC())
	if err != nil {
		t.Fatalf("restore pack: %v", err)
	}
	if restored.Status != contextpacks.StatusActive || restored.CurrentSnapshotVersion != 1 {
		t.Fatalf("unexpected restored pack state: %+v", restored)
	}
}
