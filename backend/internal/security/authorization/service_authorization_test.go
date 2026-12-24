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
