package contextpacks_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestService_PreviewSnapshotStalenessAndConcurrency(t *testing.T) {
	f := setupFixture(t)
	ctx := context.Background()
	svc := &contextpacks.Service{
		DB:         f.db,
		Repository: f.repo,
		Authz:      secauthz.NewService(),
	}

	admin := secid.Actor{
		ID:           f.userID,
		Type:         secid.ActorAdmin,
		WorkspaceID:  f.wsA,
		CredentialOK: true,
	}
	agent := secid.Actor{
		ID:           shared.NewID(),
		Type:         secid.ActorAgent,
		WorkspaceID:  f.wsA,
		CredentialOK: true,
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true, string(contextpacks.CapPackWrite): true},
	}

	// Agent cannot create Context Packs (human-only governance).
	_, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, agent, contextpacks.CreatePackRequest{
		PackKey: "cp_agent_" + shared.NewID().String()[:6],
		Name:    "Agent Attempt",
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err == nil {
		t.Fatal("expected agent CreatePack to be forbidden")
	}
	var appErr *shared.AppError
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeForbidden {
		t.Fatalf("expected 403 Forbidden for agent CreatePack, got %v", err)
	}

	// Preview works for human admin.
	preview, err := svc.Preview(ctx, f.wsA, f.spaceA1, admin, contextpacks.PreviewRequest{
		Recipe: contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("preview failed: %v", err)
	}
	if len(preview.Payload.Items) != 2 { // nodeA1a + depends_on nodeA1b
		t.Fatalf("expected 2 resolved items (nodeA1a + depends_on nodeA1b), got %d", len(preview.Payload.Items))
	}

	// Create Pack with initial snapshot.
	pack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_svc_" + shared.NewID().String()[:6],
		Name:    "Service Pack",
		Mode:    contextpacks.ModeSnapshot,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("create pack with initial snapshot: %v", err)
	}
	if pack.LatestSnapshot == nil || pack.LatestSnapshot.SnapshotVersion != 1 {
		t.Fatalf("expected snapshot v1, got %+v", pack.LatestSnapshot)
	}
	if pack.Staleness == nil || pack.Staleness.IsStale {
		t.Fatalf("expected fresh snapshot immediately after creation, got %+v", pack.Staleness)
	}

	// Unrelated graph_version bump does NOT mark Pack stale.
	if err := f.db.Exec(`UPDATE context_graphs SET graph_version = graph_version + 1 WHERE id = ?`, f.graphA1).Error; err != nil {
		t.Fatalf("bump graph_version: %v", err)
	}
	afterBump, err := svc.GetPack(ctx, f.wsA, f.spaceA1, uuid.MustParse(pack.ID), admin)
	if err != nil {
		t.Fatalf("get pack after graph bump: %v", err)
	}
	if !afterBump.Staleness.GraphVersionChanged || afterBump.Staleness.IsStale {
		t.Fatalf("expected graph_version_changed=true and is_stale=false, got %+v", afterBump.Staleness)
	}

	// Bump node, relationship, and directive versions -> independent drift counts!
	_ = f.db.Exec(`UPDATE context_nodes SET node_version = node_version + 1 WHERE id = ?`, f.nodeA1a).Error
	_ = f.db.Exec(`UPDATE context_relationships SET relationship_version = relationship_version + 1 WHERE id = ?`, f.relA1).Error
	_ = f.db.Exec(`UPDATE context_directives SET directive_version = directive_version + 1 WHERE id = ?`, f.dirA1a).Error

	drifted, err := svc.GetPack(ctx, f.wsA, f.spaceA1, uuid.MustParse(pack.ID), admin)
	if err != nil {
		t.Fatalf("get drifted pack: %v", err)
	}
	st := drifted.Staleness
	if !st.IsStale || st.DriftedNodeCount != 1 || st.DriftedRelationshipCount != 1 || st.DriftedDirectiveCount != 1 {
		t.Fatalf("expected node=1 rel=1 dir=1 drift, got %+v", st)
	}

	// Optimistic concurrency: rename bumps config_version ONLY (not recipe_version).
	newName := "Renamed Pack"
	updated, err := svc.UpdateConfig(ctx, f.wsA, f.spaceA1, uuid.MustParse(pack.ID), admin, contextpacks.UpdatePackRequest{
		BaseConfigVersion: 1,
		Name:              &newName,
	})
	if err != nil {
		t.Fatalf("rename pack: %v", err)
	}
	if updated.ConfigVersion != 2 || updated.RecipeVersion != 1 {
		t.Fatalf("expected config_version=2 recipe_version=1 after rename, got %d/%d", updated.ConfigVersion, updated.RecipeVersion)
	}
	// Stale base_config_version must fail with conflict.
	if _, err := svc.UpdateConfig(ctx, f.wsA, f.spaceA1, uuid.MustParse(pack.ID), admin, contextpacks.UpdatePackRequest{
		BaseConfigVersion: 1,
		Name:              &newName,
	}); err == nil {
		t.Fatal("expected conflict on stale base_config_version")
	}
}
