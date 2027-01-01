package contextpacks_test

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestDelivery_SnapshotFilteringDigestAndNoLeakage(t *testing.T) {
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
	agentID := shared.NewID()
	agent := secid.Actor{
		ID:           agentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  f.wsA,
		CredentialOK: true,
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true},
	}

	// Create a Snapshot Pack containing nodeA1a + depends_on nodeA1b (with relA1).
	pack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_snap_del_" + shared.NewID().String()[24:],
		Name:    "Delivery Snapshot Pack",
		Mode:    contextpacks.ModeSnapshot,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("create snapshot pack: %v", err)
	}
	packUUID := uuid.MustParse(pack.ID)

	// 1. Unfiltered agent list + get.
	listed, total, err := svc.ListAuthorizedPacks(ctx, f.wsA, f.spaceA1, agent, 50, 0)
	if err != nil {
		t.Fatalf("list authorized packs: %v", err)
	}
	if total != 1 || len(listed) != 1 || listed[0].PackID != pack.ID {
		t.Fatalf("expected 1 authorized pack, got total=%d len=%d", total, len(listed))
	}

	del1, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &packUUID})
	if err != nil {
		t.Fatalf("get unfiltered snapshot delivery: %v", err)
	}
	if del1.Filtered {
		t.Fatal("expected filtered=false for unrestricted agent")
	}
	if del1.CanonicalSnapshotDigest == "" {
		t.Fatal("expected canonical_snapshot_digest when unfiltered")
	}
	if len(del1.Items) != 2 || len(del1.Relationships) != 1 {
		t.Fatalf("expected 2 items and 1 rel, got items=%d rels=%d", len(del1.Items), len(del1.Relationships))
	}

	// Repeated call yields identical delivery_digest.
	del1Repeat, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackKey: pack.PackKey})
	if err != nil {
		t.Fatalf("get unfiltered delivery by key: %v", err)
	}
	if del1Repeat.DeliveryDigest != del1.DeliveryDigest {
		t.Fatalf("delivery_digest unstable across calls: %s vs %s", del1Repeat.DeliveryDigest, del1.DeliveryDigest)
	}

	// 2. Deny access to nodeA1b via context_access_grants.
	if err := f.db.Exec(`
		INSERT INTO context_access_grants (
			id, workspace_id, context_space_id, node_id,
			principal_type, principal_id, capability, effect, created_by, created_at, updated_at
		) VALUES (?, ?, ?, ?, 'agent', ?, ?, 'deny', ?, NOW(), NOW())
	`, shared.NewID(), f.wsA, f.spaceA1, f.nodeA1b, agentID, string(contextpacks.CapPackRead), f.userID).Error; err != nil {
		t.Fatalf("insert deny grant on nodeA1b: %v", err)
	}

	delFiltered, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &packUUID})
	if err != nil {
		t.Fatalf("get filtered snapshot delivery: %v", err)
	}
	if !delFiltered.Filtered {
		t.Fatal("expected filtered=true after denying nodeA1b")
	}
	if delFiltered.CanonicalSnapshotDigest != "" {
		t.Fatal("expected canonical_snapshot_digest omitted when filtered")
	}
	if delFiltered.DeliveryDigest == del1.DeliveryDigest {
		t.Fatal("expected delivery_digest to change after authorization narrowing")
	}
	if len(delFiltered.Items) != 1 || delFiltered.Items[0].NodeID != f.nodeA1a.String() {
		t.Fatalf("expected only nodeA1a, got %+v", delFiltered.Items)
	}
	if len(delFiltered.Relationships) != 0 {
		t.Fatalf("expected relationship to denied nodeA1b stripped, got %+v", delFiltered.Relationships)
	}

	// Verify ZERO cross-field leakage of denied node ID anywhere in serialized JSON.
	rawFiltered, _ := json.Marshal(delFiltered)
	if strings.Contains(string(rawFiltered), f.nodeA1b.String()) {
		t.Fatalf("security leak: denied node ID %s found in filtered delivery JSON: %s", f.nodeA1b, string(rawFiltered))
	}
	if strings.Contains(string(rawFiltered), "denied_count") {
		t.Fatalf("security leak: denied_count field present in agent delivery JSON")
	}

	// 3. Deny remaining nodeA1a -> Pack becomes empty-after-filter -> NOT_FOUND + omitted from list.
	if err := f.db.Exec(`
		INSERT INTO context_access_grants (
			id, workspace_id, context_space_id, node_id,
			principal_type, principal_id, capability, effect, created_by, created_at, updated_at
		) VALUES (?, ?, ?, ?, 'agent', ?, ?, 'deny', ?, NOW(), NOW())
	`, shared.NewID(), f.wsA, f.spaceA1, f.nodeA1a, agentID, string(contextpacks.CapPackRead), f.userID).Error; err != nil {
		t.Fatalf("insert deny grant on nodeA1a: %v", err)
	}

	listedAfter, totalAfter, err := svc.ListAuthorizedPacks(ctx, f.wsA, f.spaceA1, agent, 50, 0)
	if err != nil {
		t.Fatalf("list after full deny: %v", err)
	}
	if totalAfter != 0 || len(listedAfter) != 0 {
		t.Fatalf("expected 0 packs after full deny, got %d", totalAfter)
	}

	_, err = svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &packUUID})
	var appErr *shared.AppError
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeNotFound {
		t.Fatalf("expected NOT_FOUND when pack is empty after filtering, got %v", err)
	}
}

func TestDelivery_ViaRelationshipIDClearedWhenSourceDenied(t *testing.T) {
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
	agentID := shared.NewID()
	agent := secid.Actor{
		ID:           agentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  f.wsA,
		CredentialOK: true,
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true},
	}

	// Snapshot includes nodeA1a --depends_on--> nodeA1b (relA1).
	// On the resolved target item (nodeA1b), ViaRelationshipID points to relA1.
	pack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_via_rel_" + shared.NewID().String()[24:],
		Name:    "ViaRel Projection Pack",
		Mode:    contextpacks.ModeSnapshot,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("create pack: %v", err)
	}
	packUUID := uuid.MustParse(pack.ID)

	// 1. When both endpoints are authorized, ViaRelationshipID is preserved on nodeA1b.
	unfiltered, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &packUUID})
	if err != nil {
		t.Fatalf("unfiltered delivery: %v", err)
	}
	var preservedRelID string
	for _, it := range unfiltered.Items {
		if it.NodeID == f.nodeA1b.String() && it.ViaRelationshipID != nil {
			preservedRelID = *it.ViaRelationshipID
		}
	}
	if preservedRelID == "" {
		t.Fatal("expected ViaRelationshipID to be preserved on nodeA1b when relationship survives authorization")
	}

	// 2. Deny the SOURCE node (nodeA1a). The target node (nodeA1b) survives,
	//    but the depends_on relationship is dropped. ViaRelationshipID MUST be
	//    cleared and the dropped relationship ID MUST NOT appear anywhere in JSON.
	if err := f.db.Exec(`
		INSERT INTO context_access_grants (
			id, workspace_id, context_space_id, node_id,
			principal_type, principal_id, capability, effect, created_by, created_at, updated_at
		) VALUES (?, ?, ?, ?, 'agent', ?, ?, 'deny', ?, NOW(), NOW())
	`, shared.NewID(), f.wsA, f.spaceA1, f.nodeA1a, agentID, string(contextpacks.CapPackRead), f.userID).Error; err != nil {
		t.Fatalf("insert deny grant on source nodeA1a: %v", err)
	}

	filtered, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &packUUID})
	if err != nil {
		t.Fatalf("filtered delivery with denied source: %v", err)
	}
	if !filtered.Filtered {
		t.Fatal("expected filtered=true when source node is denied")
	}
	if len(filtered.Items) != 1 || filtered.Items[0].NodeID != f.nodeA1b.String() {
		t.Fatalf("expected only surviving target nodeA1b, got %+v", filtered.Items)
	}
	if filtered.Items[0].ViaRelationshipID != nil {
		t.Fatalf("security leak: dangling ViaRelationshipID %s remained on nodeA1b", *filtered.Items[0].ViaRelationshipID)
	}
	if len(filtered.Relationships) != 0 {
		t.Fatalf("expected 0 surviving relationships, got %+v", filtered.Relationships)
	}

	rawJSON, _ := json.Marshal(filtered)
	if strings.Contains(string(rawJSON), preservedRelID) {
		t.Fatalf("security leak: dropped relationship ID %s appeared in delivery JSON: %s", preservedRelID, string(rawJSON))
	}
	if strings.Contains(string(rawJSON), f.nodeA1a.String()) {
		t.Fatalf("security leak: denied source node ID %s appeared in delivery JSON: %s", f.nodeA1a, string(rawJSON))
	}
}

func TestDelivery_LiveModeArchivedAndRevokedAgent(t *testing.T) {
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
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true},
	}

	livePack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_live_del_" + shared.NewID().String()[24:],
		Name:    "Live Delivery Pack",
		Mode:    contextpacks.ModeLive,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("create live pack: %v", err)
	}
	liveUUID := uuid.MustParse(livePack.ID)

	// Initial live delivery.
	d1, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &liveUUID})
	if err != nil {
		t.Fatalf("initial live delivery: %v", err)
	}
	if d1.Mode != contextpacks.ModeLive || d1.CompletenessState != contextpacks.CompletenessComplete {
		t.Fatalf("unexpected live delivery mode/completeness: %s / %s", d1.Mode, d1.CompletenessState)
	}

	// Update nodeA1a version + graph_version -> live delivery reflects new version & digest.
	if err := f.db.Exec(`UPDATE context_nodes SET name = 'Node A1a Updated', node_version = node_version + 1 WHERE id = ?`, f.nodeA1a).Error; err != nil {
		t.Fatalf("update nodeA1a: %v", err)
	}
	if err := f.db.Exec(`UPDATE context_graphs SET graph_version = graph_version + 1 WHERE id = ?`, f.graphA1).Error; err != nil {
		t.Fatalf("update graph_version: %v", err)
	}
	d2, err := svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &liveUUID})
	if err != nil {
		t.Fatalf("updated live delivery: %v", err)
	}
	if d2.GraphVersion != d1.GraphVersion+1 {
		t.Fatalf("expected live graph_version=%d, got %d", d1.GraphVersion+1, d2.GraphVersion)
	}
	if d2.DeliveryDigest == d1.DeliveryDigest {
		t.Fatal("expected live delivery_digest to change after node update")
	}

	// Archive pack -> omitted from list and returns NOT_FOUND on get.
	if _, err := svc.ArchivePack(ctx, f.wsA, f.spaceA1, liveUUID, admin); err != nil {
		t.Fatalf("archive live pack: %v", err)
	}
	listed, total, err := svc.ListAuthorizedPacks(ctx, f.wsA, f.spaceA1, agent, 50, 0)
	if err != nil {
		t.Fatalf("list after archive: %v", err)
	}
	if total != 0 || len(listed) != 0 {
		t.Fatalf("expected archived pack omitted from list, got %d", total)
	}
	_, err = svc.GetPackDelivery(ctx, f.wsA, f.spaceA1, agent, contextpacks.GetDeliveryRequest{PackID: &liveUUID})
	var appErr *shared.AppError
	if !errors.As(err, &appErr) || appErr.Code != shared.CodeNotFound {
		t.Fatalf("expected NOT_FOUND for archived pack, got %v", err)
	}

	// Revoked agent credential rejected before reaching DB.
	revokedAgent := secid.Actor{
		ID:           agent.ID,
		Type:         secid.ActorAgent,
		WorkspaceID:  f.wsA,
		CredentialOK: false,
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true},
	}
	_, _, err = svc.ListAuthorizedPacks(ctx, f.wsA, f.spaceA1, revokedAgent, 50, 0)
	if err == nil {
		t.Fatal("expected revoked agent to be rejected on ListAuthorizedPacks")
	}
	if !errors.As(err, &appErr) || (appErr.Code != shared.CodeUnauthorized && appErr.Code != shared.CodeForbidden) {
		t.Fatalf("expected UNAUTHORIZED/FORBIDDEN for revoked agent, got %v", err)
	}
}
