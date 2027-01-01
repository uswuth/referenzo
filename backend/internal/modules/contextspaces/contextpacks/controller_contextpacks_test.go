package contextpacks_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type stubSpaceSvc struct {
	spaces.ServiceInterface
	actor secid.Actor
}

func (s *stubSpaceSvc) ResolveHumanActor(_ context.Context, _, _ uuid.UUID) (secid.Actor, error) {
	return s.actor, nil
}

func newPackTestApp(f *fixture, actor secid.Actor) *fiber.App {
	svc := &contextpacks.Service{
		DB:         f.db,
		Repository: f.repo,
		Authz:      secauthz.NewService(),
	}
	ctrl := &contextpacks.Controller{
		Service:   svc,
		Spaces:    &stubSpaceSvc{actor: actor},
		Validator: shared.NewValidator(),
	}
	app := fiber.New(fiber.Config{ErrorHandler: middleware.ErrorHandler(nil)})
	app.Use(func(c fiber.Ctx) error {
		c.Locals(middleware.LocalUserIDKey, actor.ID)
		return c.Next()
	})
	ctrl.RegisterRoutes(app.Group("/workspaces/:workspaceId/context-spaces/:spaceId/context-packs"))
	return app
}

func doJSON(t *testing.T, app *fiber.App, method, path string, body any) (int, []byte) {
	t.Helper()
	var buf io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		buf = bytes.NewReader(raw)
	}
	req := httptest.NewRequest(method, path, buf)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("%s %s failed: %v", method, path, err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, data
}

func TestCanonicalDigest_StrictSortedKeysAndByteStability(t *testing.T) {
	type outOfOrder struct {
		Zebra int            `json:"zebra"`
		Alpha []string       `json:"alpha"`
		Mid   map[string]any `json:"mid"`
	}
	a := outOfOrder{
		Zebra: 7,
		Alpha: []string{}, // empty array MUST stay []
		Mid:   map[string]any{"b": 2, "a": 1},
	}
	rawA, digA := contextpacks.CanonicalDigest(a)
	want := `{"alpha":[],"mid":{"a":1,"b":2},"zebra":7}`
	if rawA != want {
		t.Fatalf("canonical JSON mismatch:\n got: %s\nwant: %s", rawA, want)
	}
	// Verify map with identical keys/values produces exact same bytes & digest.
	b := map[string]any{
		"mid":   map[string]any{"a": 1, "b": 2},
		"zebra": 7,
		"alpha": []any{},
	}
	rawB, digB := contextpacks.CanonicalDigest(b)
	if rawB != want || digB != digA {
		t.Fatalf("expected identical canonical bytes/digest across struct and map:\n rawB=%s digB=%s\n want=%s digA=%s", rawB, digB, want, digA)
	}

	// Verify CanonicalPayload keys are strictly sorted alphabetically (assets before blockers before completeness_state...).
	payload := contextpacks.CanonicalPayload{
		CompletenessState:    contextpacks.CompletenessComplete,
		MandatoryConstraints: []contextpacks.ConstraintDTO{},
		Items:                []contextpacks.ResolvedItemDTO{},
		Relationships:        []contextpacks.ResolvedRelDTO{},
		Assets:               []contextpacks.ResolvedAssetDTO{},
		Blockers:             []contextpacks.BlockerDTO{},
		Conflicts:            []contextpacks.ConflictDTO{},
		Warnings:             []string{},
	}
	rawP, _ := contextpacks.CanonicalDigest(payload)
	wantPrefix := `{"assets":[],"blockers":[],"completeness_state":"complete","conflicts":[],"items":[],"mandatory_constraints":[],"relationships":[],"warnings":[]}`
	if rawP != wantPrefix {
		t.Fatalf("CanonicalPayload key order mismatch:\n got: %s\nwant: %s", rawP, wantPrefix)
	}
}

func TestHTTP_ContextPacksRoundTripAndAuthorization(t *testing.T) {
	f := setupFixture(t)
	base := fmt.Sprintf("/workspaces/%s/context-spaces/%s/context-packs", f.wsA, f.spaceA1)

	admin := secid.Actor{ID: f.userID, Type: secid.ActorAdmin, WorkspaceID: f.wsA, CredentialOK: true}
	agent := secid.Actor{
		ID: shared.NewID(), Type: secid.ActorAgent, WorkspaceID: f.wsA, CredentialOK: true,
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true, string(contextpacks.CapPackWrite): true},
	}

	adminApp := newPackTestApp(f, admin)
	agentApp := newPackTestApp(f, agent)

	// 1. Validation error on missing pack_key
	status, _ := doJSON(t, adminApp, http.MethodPost, base+"/", map[string]any{"name": "No Key"})
	if status != http.StatusBadRequest && status != http.StatusUnprocessableEntity {
		t.Fatalf("expected 400/422 validation error, got %d", status)
	}

	// 2. Preview -> 200 OK
	status, rawPrev := doJSON(t, adminApp, http.MethodPost, base+"/preview", contextpacks.PreviewRequest{
		Recipe: contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if status != http.StatusOK {
		t.Fatalf("preview expected 200, got %d: %s", status, string(rawPrev))
	}

	// 3. Create Pack -> 201 Created
	key := "cp_http_" + shared.NewID().String()[:6]
	status, rawCreated := doJSON(t, adminApp, http.MethodPost, base+"/", contextpacks.CreatePackRequest{
		PackKey: key,
		Name:    "HTTP Pack",
		Mode:    contextpacks.ModeSnapshot,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if status != http.StatusCreated {
		t.Fatalf("create expected 201, got %d: %s", status, string(rawCreated))
	}
	var createdEnv struct {
		Data contextpacks.PackDTO `json:"data"`
	}
	if err := json.Unmarshal(rawCreated, &createdEnv); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	packID := createdEnv.Data.ID
	if createdEnv.Data.LatestSnapshot == nil || createdEnv.Data.LatestSnapshot.SnapshotVersion != 1 {
		t.Fatalf("expected snapshot v1 in create response: %+v", createdEnv.Data)
	}

	// 4. List -> 200 OK & Get -> 200 OK
	if status, _ = doJSON(t, adminApp, http.MethodGet, base+"/", nil); status != http.StatusOK {
		t.Fatalf("list expected 200, got %d", status)
	}
	if status, _ = doJSON(t, adminApp, http.MethodGet, base+"/"+packID, nil); status != http.StatusOK {
		t.Fatalf("get expected 200, got %d", status)
	}

	// 5. Patch config -> 200 OK; stale base_config_version -> 409 Conflict
	newName := "HTTP Pack Renamed"
	status, _ = doJSON(t, adminApp, http.MethodPatch, base+"/"+packID, contextpacks.UpdatePackRequest{
		BaseConfigVersion: 1,
		Name:              &newName,
	})
	if status != http.StatusOK {
		t.Fatalf("patch expected 200, got %d", status)
	}
	status, _ = doJSON(t, adminApp, http.MethodPatch, base+"/"+packID, contextpacks.UpdatePackRequest{
		BaseConfigVersion: 1,
		Name:              &newName,
	})
	if status != http.StatusConflict {
		t.Fatalf("stale patch expected 409 Conflict, got %d", status)
	}

	// 6. Save Snapshot v2 -> 201 Created
	status, rawSnap := doJSON(t, adminApp, http.MethodPost, base+"/"+packID+"/snapshots", contextpacks.SaveSnapshotRequest{})
	if status != http.StatusCreated {
		t.Fatalf("save snapshot expected 201, got %d: %s", status, string(rawSnap))
	}

	// 7. Archive -> 200 OK, Restore -> 200 OK
	status, _ = doJSON(t, adminApp, http.MethodPost, base+"/"+packID+"/archive", nil)
	if status != http.StatusOK {
		t.Fatalf("archive expected 200, got %d", status)
	}
	status, rawRest := doJSON(t, adminApp, http.MethodPost, base+"/"+packID+"/restore", nil)
	if status != http.StatusOK {
		t.Fatalf("restore expected 200, got %d: %s", status, string(rawRest))
	}
	var restEnv struct {
		Data contextpacks.PackDTO `json:"data"`
	}
	_ = json.Unmarshal(rawRest, &restEnv)
	if restEnv.Data.CurrentSnapshotVersion != 2 || restEnv.Data.Status != contextpacks.StatusActive {
		t.Fatalf("expected restored active pack with 2 snapshots, got %+v", restEnv.Data)
	}

	// 8. Agent rejected with 403 Forbidden on ALL 5 mutating HTTP routes
	for _, tc := range []struct {
		method, path string
		body         any
	}{
		{http.MethodPost, base + "/", contextpacks.CreatePackRequest{PackKey: "cp_ag_" + shared.NewID().String()[:6], Name: "Ag", Recipe: contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}}}},
		{http.MethodPatch, base + "/" + packID, contextpacks.UpdatePackRequest{BaseConfigVersion: 4, Name: &newName}},
		{http.MethodPost, base + "/" + packID + "/snapshots", contextpacks.SaveSnapshotRequest{}},
		{http.MethodPost, base + "/" + packID + "/archive", nil},
		{http.MethodPost, base + "/" + packID + "/restore", nil},
	} {
		status, raw := doJSON(t, agentApp, tc.method, tc.path, tc.body)
		if status != http.StatusForbidden {
			t.Fatalf("agent %s %s expected 403 Forbidden, got %d: %s", tc.method, tc.path, status, string(raw))
		}
	}
}
