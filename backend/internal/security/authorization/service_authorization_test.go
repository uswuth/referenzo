package authorization

import (
	"testing"

	"github.com/google/uuid"

	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestAuthorizeWorkspaceAndActorInvariants(t *testing.T) {
	svc := NewService()
	wsID := uuid.New()
	otherWSID := uuid.New()
	spaceID := uuid.New()
	otherSpaceID := uuid.New()
	actorID := uuid.New()

	t.Run("rejects nil actor workspace id even for admin (AUD-007)", func(t *testing.T) {
		actor := secid.Actor{
			ID:           actorID,
			Type:         secid.ActorAdmin,
			WorkspaceID:  uuid.Nil,
			CredentialOK: true,
		}
		err := svc.Authorize(actor, ResourceScope{WorkspaceID: wsID}, CapWorkspaceUpdate)
		if err == nil {
			t.Fatal("expected 403 Forbidden for nil actor.WorkspaceID")
		}
		appErr, ok := err.(*shared.AppError)
		if !ok || appErr.HTTPStatus != 403 {
			t.Fatalf("expected 403 AppError, got %v", err)
		}
	})

	t.Run("rejects cross-workspace access", func(t *testing.T) {
		actor := secid.Actor{
			ID:           actorID,
			Type:         secid.ActorAdmin,
			WorkspaceID:  otherWSID,
			CredentialOK: true,
		}
		err := svc.Authorize(actor, ResourceScope{WorkspaceID: wsID}, CapWorkspaceRead)
		if err == nil {
			t.Fatal("expected 403 Forbidden for cross-workspace access")
		}
	})

	t.Run("allows admin within own workspace", func(t *testing.T) {
		actor := secid.Actor{
			ID:           actorID,
			Type:         secid.ActorAdmin,
			WorkspaceID:  wsID,
			CredentialOK: true,
		}
		if err := svc.Authorize(actor, ResourceScope{WorkspaceID: wsID}, CapWorkspaceArchive); err != nil {
			t.Fatalf("expected admin allowed, got %v", err)
		}
	})

	t.Run("denies administrative capability to agent and collaborator", func(t *testing.T) {
		for _, typ := range []secid.ActorType{secid.ActorAgent, secid.ActorCollaborator} {
			actor := secid.Actor{
				ID:           actorID,
				Type:         typ,
				WorkspaceID:  wsID,
				CredentialOK: true,
				Capabilities: map[string]bool{string(CapAgentsManage): true},
			}
			if err := svc.Authorize(actor, ResourceScope{WorkspaceID: wsID}, CapAgentsManage); err == nil {
				t.Fatalf("expected %s denied admin capability", typ)
			}
		}
	})

	t.Run("enforces context space isolation when both set", func(t *testing.T) {
		actor := secid.Actor{
			ID:           actorID,
			Type:         secid.ActorAgent,
			WorkspaceID:  wsID,
			SpaceID:      &spaceID,
			CredentialOK: true,
			Capabilities: map[string]bool{"canvas.read": true},
		}
		if err := svc.Authorize(actor, ResourceScope{WorkspaceID: wsID, SpaceID: &otherSpaceID}, Capability("canvas.read")); err == nil {
			t.Fatal("expected cross-space denial")
		}
		if err := svc.Authorize(actor, ResourceScope{WorkspaceID: wsID, SpaceID: &spaceID}, Capability("canvas.read")); err != nil {
			t.Fatalf("expected same-space allowed, got %v", err)
		}
	})

	t.Run("rejects unverified credential", func(t *testing.T) {
		actor := secid.Actor{
			ID:           actorID,
			Type:         secid.ActorAdmin,
			WorkspaceID:  wsID,
			CredentialOK: false,
		}
		err := svc.Authorize(actor, ResourceScope{WorkspaceID: wsID}, CapWorkspaceRead)
		appErr, ok := err.(*shared.AppError)
		if !ok || appErr.HTTPStatus != 401 {
			t.Fatalf("expected 401 AppError, got %v", err)
		}
	})
}

func TestDirectiveCapabilitiesConsistency(t *testing.T) {
	svc := NewService()
	wsID := uuid.New()
	spaceID := uuid.New()
	actorID := uuid.New()
	scope := ResourceScope{WorkspaceID: wsID, SpaceID: &spaceID}

	t.Run("administrative registry contains directive archive and restore only", func(t *testing.T) {
		if !IsAdministrative(CapDirectiveArchive) {
			t.Fatal("expected directive.archive to be administrative")
		}
		if !IsAdministrative(CapDirectiveRestore) {
			t.Fatal("expected directive.restore to be administrative")
		}
		if IsAdministrative(CapDirectiveRead) {
			t.Fatal("expected directive.read to be non-administrative")
		}
		if IsAdministrative(Capability("directive.manage")) {
			t.Fatal("expected obsolete directive.manage not to be registered")
		}
	})

	t.Run("admin is authorized for directive read archive and restore", func(t *testing.T) {
		admin := secid.Actor{
			ID:           actorID,
			Type:         secid.ActorAdmin,
			WorkspaceID:  wsID,
			CredentialOK: true,
		}
		for _, cap := range []Capability{CapDirectiveRead, CapDirectiveArchive, CapDirectiveRestore} {
			if err := svc.Authorize(admin, scope, cap); err != nil {
				t.Fatalf("expected admin allowed %s, got %v", cap, err)
			}
		}
	})

	t.Run("collaborator is denied directive archive and restore by default and with explicit grant", func(t *testing.T) {
		collab, ok := ActorFromWorkspaceMembership(wsID, actorID, false, "member", "active")
		if !ok {
			t.Fatal("expected active collaborator actor")
		}
		if err := svc.Authorize(collab, scope, CapDirectiveRead); err != nil {
			t.Fatalf("expected collaborator allowed directive.read, got %v", err)
		}
		for _, cap := range []Capability{CapDirectiveArchive, CapDirectiveRestore} {
			if err := svc.Authorize(collab, scope, cap); err == nil {
				t.Fatalf("expected collaborator denied %s by default", cap)
			}
		}

		collab.Capabilities = map[string]bool{
			string(CapDirectiveArchive): true,
			string(CapDirectiveRestore): true,
		}
		for _, cap := range []Capability{CapDirectiveArchive, CapDirectiveRestore} {
			if err := svc.Authorize(collab, scope, cap); err == nil {
				t.Fatalf("expected collaborator denied administrative %s even with explicit map entry", cap)
			}
		}
	})

	t.Run("viewer is strictly read-only for directives", func(t *testing.T) {
		viewer, ok := ActorFromWorkspaceMembership(wsID, actorID, false, "viewer", "active")
		if !ok {
			t.Fatal("expected active viewer actor")
		}
		if err := svc.Authorize(viewer, scope, CapDirectiveRead); err != nil {
			t.Fatalf("expected viewer allowed directive.read, got %v", err)
		}
		for _, cap := range []Capability{"directive.create", "directive.update", CapDirectiveArchive, CapDirectiveRestore} {
			if err := svc.Authorize(viewer, scope, cap); err == nil {
				t.Fatalf("expected viewer denied %s", cap)
			}
		}
	})

	t.Run("agent cannot escalate to directive archive or restore", func(t *testing.T) {
		agent := secid.Actor{
			ID:           actorID,
			Type:         secid.ActorAgent,
			WorkspaceID:  wsID,
			SpaceID:      &spaceID,
			CredentialOK: true,
			Capabilities: map[string]bool{
				string(CapDirectiveRead):    true,
				string(CapDirectiveArchive): true,
				string(CapDirectiveRestore): true,
			},
		}
		if err := svc.Authorize(agent, scope, CapDirectiveRead); err != nil {
			t.Fatalf("expected agent allowed directive.read, got %v", err)
		}
		for _, cap := range []Capability{CapDirectiveArchive, CapDirectiveRestore} {
			if err := svc.Authorize(agent, scope, cap); err == nil {
				t.Fatalf("expected agent denied administrative %s", cap)
			}
		}
	})
}
