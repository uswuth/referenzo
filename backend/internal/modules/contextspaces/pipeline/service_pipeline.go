package pipeline

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/discovery"
	"referenzo/backend/internal/modules/contextspaces/prioritization"
	"referenzo/backend/internal/modules/contextspaces/receipts"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

const CapPipelineRead secauthz.Capability = retrieval.CapContextRetrieve

// ScopeHint optionally narrows task discovery with explicit hints.
type ScopeHint struct {
	DirectiveIDs []string `json:"directive_ids,omitempty"`
	NodeIDs      []string `json:"node_ids,omitempty"`
	Tags         []string `json:"tags,omitempty"`
}

// PipelineRequest is the task-aware context assembly input (no Pack ID required).
type PipelineRequest struct {
	SpaceID                  *uuid.UUID
	Task                     string
	ScopeHint                *ScopeHint
	Profile                  string
	TokenBudget              int
	MaxHops                  int
	IncludeDeprecated        bool
	AcknowledgeTruncatedDeps bool
	IdempotencyKey           *string
	CorrelationID            string
}

// PipelineDeliveryDTO is the deterministic, authorized task-context projection
// returned by the Context Pipeline and referenzo_assemble_task_context.
type PipelineDeliveryDTO struct {
	Mode                 string                                 `json:"mode"` // "pipeline"
	WorkspaceID          string                                 `json:"workspace_id"`
	ContextSpaceID       string                                 `json:"context_space_id"`
	GraphID              string                                 `json:"graph_id"`
	GraphVersion         int64                                  `json:"graph_version"`
	SpaceVersion         int64                                  `json:"space_version"`
	Method               string                                 `json:"method"`
	ProfileUsed          discovery.ProfileID                    `json:"profile_used"`
	ProfileSource        discovery.ProfileSource                `json:"profile_source"`
	RecommendedScope     contextpacks.SelectionScope            `json:"recommended_scope"`
	CompletenessState    contextpacks.CompletenessState         `json:"completeness_state"`
	Budget               prioritization.BudgetMetadata          `json:"budget"`
	Filtered             bool                                   `json:"filtered"`
	DeliveryDigest       string                                 `json:"delivery_digest"`
	Directives           []contextpacks.AgentDirectiveMetaDTO   `json:"directives"`
	Items                []contextpacks.ResolvedItemDTO         `json:"items"`
	MandatoryConstraints []contextpacks.ConstraintDTO           `json:"mandatory_constraints"`
	Relationships        []contextpacks.ResolvedRelDTO          `json:"relationships"`
	Assets               []contextpacks.ResolvedAssetDTO        `json:"assets"`
	Blockers             []contextpacks.BlockerDTO              `json:"blockers"`
	Conflicts            []contextpacks.ConflictDTO             `json:"conflicts"`
	Warnings             []string                               `json:"warnings"`
	DiscoveryMatches     []discovery.CandidateMatch             `json:"discovery_matches"`
	TokenEstimate        contextpacks.TokenEstimateDTO          `json:"token_estimate"`
}

type pipelineDigestInput struct {
	Mode                 string                               `json:"mode"`
	ContextSpaceID       string                               `json:"context_space_id"`
	Method               string                               `json:"method"`
	ProfileUsed          discovery.ProfileID                  `json:"profile_used"`
	ProfileSource        discovery.ProfileSource              `json:"profile_source"`
	RecommendedScope     contextpacks.SelectionScope          `json:"recommended_scope"`
	CompletenessState    contextpacks.CompletenessState       `json:"completeness_state"`
	Budget               prioritization.BudgetMetadata        `json:"budget"`
	Filtered             bool                                 `json:"filtered"`
	GraphVersion         int64                                `json:"graph_version"`
	SpaceVersion         int64                                `json:"space_version"`
	Directives           []contextpacks.AgentDirectiveMetaDTO `json:"directives"`
	Items                []contextpacks.ResolvedItemDTO       `json:"items"`
	MandatoryConstraints []contextpacks.ConstraintDTO         `json:"mandatory_constraints"`
	Relationships        []contextpacks.ResolvedRelDTO        `json:"relationships"`
	Assets               []contextpacks.ResolvedAssetDTO      `json:"assets"`
	Blockers             []contextpacks.BlockerDTO            `json:"blockers"`
	Conflicts            []contextpacks.ConflictDTO           `json:"conflicts"`
	Warnings             []string                             `json:"warnings"`
	DiscoveryMatches     []discovery.CandidateMatch           `json:"discovery_matches"`
}

// Service orchestrates all six Context Pipeline stages over one consistent
// REPEATABLE READ READ ONLY PostgreSQL transaction without duplicating any
// resolver, discovery, prioritization, or authorization logic.
type Service struct {
	DB           *gorm.DB                  `di.inject:"platform.database"`
	Authz        secauthz.ServiceInterface `di.inject:"security.authorization_service"`
	ContextPacks *contextpacks.Service     `di.inject:"contextspaces.pack_service"`
	Receipts     receipts.ReceiptWriter    `di.inject:"contextspaces.receipt_writer"`
	Discoverer   discovery.Discoverer      // optional; defaults to DeterministicDiscoverer
}

// AssembleTaskContext executes:
//  1. Authz & input validation (rejects cross-Workspace, revoked creds, negative budget, unknown profile)
//  2. Single REPEATABLE READ READ ONLY transaction:
//     a. Authorized Universe Load (discovery.Loader.LoadAuthorizedUniverseTx)
//     b. Deterministic Discovery (no DB calls)
//     c. Canonical Space Snapshot Load on exact same *sql.Tx (contextpacks.LoadSpaceSnapshotInputsTx)
//     d. Context Assembly (contextpacks.Resolve)
//     e. Token Prioritization (prioritization.Prioritize)
//     f. Final Authorization Projection (contextpacks.ProjectPayloadForDelivery)
//     g. Post-projection Delivery Digest (contextpacks.CanonicalDigest)
//  3. After tx rollback, best-effort metadata-only receipt persistence via the
//     shared ReceiptWriter (never exposes receipt internals in PipelineDeliveryDTO).
func (s *Service) AssembleTaskContext(
	ctx context.Context,
	workspaceID uuid.UUID,
	actor secid.Actor,
	req PipelineRequest,
) (*PipelineDeliveryDTO, error) {
	startedAt := time.Now().UTC()
	task := strings.TrimSpace(req.Task)
	if task == "" {
		return nil, shared.NewValidationError("task is required", nil)
	}
	if req.TokenBudget < 0 {
		return nil, shared.NewValidationError(prioritization.ErrNegativeBudget.Error(), nil)
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: req.SpaceID}, CapPipelineRead); err != nil {
		return nil, err
	}

	// Validate explicit profile early (unknown explicit -> VALIDATION_ERROR).
	resolvedProfile, err := discovery.ResolveProfile(req.Profile, task)
	if err != nil {
		return nil, shared.NewValidationError(err.Error(), nil)
	}

	var hintDirs, hintNodes []uuid.UUID
	var hintTags []string
	var hintDirStrings, hintNodeStrings []string
	if req.ScopeHint != nil {
		for _, raw := range req.ScopeHint.DirectiveIDs {
			trimmed := strings.TrimSpace(raw)
			id, pErr := uuid.Parse(trimmed)
			if pErr != nil {
				return nil, shared.NewValidationError("invalid directive_id in scope_hint", nil)
			}
			hintDirs = append(hintDirs, id)
			hintDirStrings = append(hintDirStrings, id.String())
		}
		for _, raw := range req.ScopeHint.NodeIDs {
			trimmed := strings.TrimSpace(raw)
			id, pErr := uuid.Parse(trimmed)
			if pErr != nil {
				return nil, shared.NewValidationError("invalid node_id in scope_hint", nil)
			}
			hintNodes = append(hintNodes, id)
			hintNodeStrings = append(hintNodeStrings, id.String())
		}
		hintTags = req.ScopeHint.Tags
	}

	taskHash, taskHashAlgo := receipts.ComputeTaskHash(task, nil)
	spaceIDStr := ""
	if req.SpaceID != nil {
		spaceIDStr = req.SpaceID.String()
	}
	var idemKey *string
	if req.IdempotencyKey != nil {
		if k := strings.TrimSpace(*req.IdempotencyKey); k != "" {
			idemKey = &k
		}
	}
	baseReceipt := receipts.DeliveryReceipt{
		WorkspaceID:               workspaceID,
		ActorID:                   actor.ID,
		ActorType:                 actor.Type,
		DeliveryMode:              receipts.ModePipeline,
		IdempotencyKey:            idemKey,
		RequestFingerprintVersion: receipts.RequestFingerprintVersionV1,
		RequestFingerprint: receipts.ComputeRequestFingerprintV1(receipts.FingerprintInput{
			DeliveryMode:      receipts.ModePipeline,
			SpaceID:           spaceIDStr,
			TaskHash:          taskHash,
			DirectiveIDs:      hintDirStrings,
			NodeIDs:           hintNodeStrings,
			Tags:              hintTags,
			Profile:           req.Profile,
			TokenBudget:       req.TokenBudget,
			MaxHops:           req.MaxHops,
			IncludeDeprecated: req.IncludeDeprecated,
		}),
		TaskHash:          taskHash,
		TaskHashAlgo:      taskHashAlgo,
		ProfileUsed:       string(resolvedProfile.ProfileUsed),
		ProfileSource:     string(resolvedProfile.ProfileSource),
		BudgetRequested:   req.TokenBudget,
		EstimatorVersion:  "v1",
		DigestVersion:     receipts.DigestVersionV1,
		RecordedAt:        startedAt,
	}

	if err := ctx.Err(); err != nil {
		baseReceipt.Status = receipts.StatusCancelled
		baseReceipt.ErrorCode = cancelErrorCode(err)
		baseReceipt.DurationMs = int(time.Since(startedAt).Milliseconds())
		_ = s.recordReceipt(req.CorrelationID, baseReceipt)
		return nil, err
	}

	out, recMeta, err := s.runAssemblyTx(ctx, workspaceID, actor, req, task, resolvedProfile, hintDirs, hintNodes, hintTags)
	baseReceipt.DurationMs = int(time.Since(startedAt).Milliseconds())
	if err != nil {
		switch {
		case errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded):
			baseReceipt.Status = receipts.StatusCancelled
			baseReceipt.ErrorCode = cancelErrorCode(err)
		case isNoMatchError(err):
			now := time.Now().UTC()
			baseReceipt.Status = receipts.StatusNoMatch
			baseReceipt.ErrorCode = "NO_CONFIDENT_CONTEXT_MATCH"
			baseReceipt.CompletedAt = &now
		default:
			baseReceipt.Status = receipts.StatusFailed
			baseReceipt.ErrorCode = classifyErrorCode(err)
		}
		if conflictErr := s.recordReceipt(req.CorrelationID, baseReceipt); conflictErr != nil {
			return nil, conflictErr
		}
		return nil, err
	}

	completedAt := time.Now().UTC()
	baseReceipt.Status = receipts.StatusCompleted
	baseReceipt.CompletedAt = &completedAt
	baseReceipt.ContextSpaceID = &recMeta.spaceID
	baseReceipt.GraphID = &recMeta.graphID
	baseReceipt.GraphVersion = &recMeta.graphVersion
	baseReceipt.SpaceVersion = &recMeta.spaceVersion
	baseReceipt.DiscoveryMethod = out.Method
	baseReceipt.RecommendedScope = string(out.RecommendedScope)
	baseReceipt.CompletenessState = string(out.CompletenessState)
	baseReceipt.BudgetEstimated = out.Budget.Estimated
	baseReceipt.BudgetExceeded = out.Budget.Exceeded
	baseReceipt.BudgetTrimmed = out.Budget.Trimmed
	if out.Budget.EstimatorVersion != "" {
		baseReceipt.EstimatorVersion = out.Budget.EstimatorVersion
	}
	baseReceipt.Filtered = out.Filtered
	baseReceipt.RemovedBudgetCount = recMeta.removedBudgetCount
	baseReceipt.DeliveredNodeCount = len(out.Items)
	baseReceipt.DeliveredRelCount = len(out.Relationships)
	baseReceipt.DeliveryDigest = out.DeliveryDigest
	baseReceipt.DiscoveryTrace = buildTraceEntries(out.DiscoveryMatches)

	if conflictErr := s.recordReceipt(req.CorrelationID, baseReceipt); conflictErr != nil {
		return nil, conflictErr
	}
	return out, nil
}

type assemblyReceiptMeta struct {
	spaceID            uuid.UUID
	graphID            uuid.UUID
	graphVersion       int64
	spaceVersion       int64
	removedBudgetCount int
}

func (s *Service) runAssemblyTx(
	ctx context.Context,
	workspaceID uuid.UUID,
	actor secid.Actor,
	req PipelineRequest,
	task string,
	resolvedProfile discovery.ResolvedProfile,
	hintDirs []uuid.UUID,
	hintNodes []uuid.UUID,
	hintTags []string,
) (*PipelineDeliveryDTO, assemblyReceiptMeta, error) {
	sqlDB, err := s.DB.DB()
	if err != nil {
		return nil, assemblyReceiptMeta{}, err
	}
	tx, err := sqlDB.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, assemblyReceiptMeta{}, err
	}
	defer func() { _ = tx.Rollback() }()

	// Stage 2a: Authorized Universe Load (strictly inside tx).
	loader := &discovery.Loader{
		DB:    s.DB,
		Authz: s.Authz,
	}
	query := discovery.DiscoveryQuery{
		Task:                 task,
		Profile:              req.Profile,
		SpaceID:              req.SpaceID,
		ExplicitDirectiveIDs: hintDirs,
		ExplicitNodeIDs:      hintNodes,
		Tags:                 hintTags,
	}
	universe, err := loader.LoadAuthorizedUniverseTx(ctx, tx, workspaceID, actor, query)
	if err != nil {
		return nil, assemblyReceiptMeta{}, err
	}

	// Stage 2b: Pure Discovery (zero DB calls).
	disc := s.Discoverer
	if disc == nil {
		disc = discovery.NewDeterministicDiscoverer()
	}
	discRes, err := disc.Discover(ctx, universe)
	if err != nil {
		if errors.Is(err, discovery.ErrNoConfidentContextMatch) {
			return nil, assemblyReceiptMeta{}, shared.NewNotFoundError(err.Error())
		}
		if errors.Is(err, discovery.ErrInvalidProfile) {
			return nil, assemblyReceiptMeta{}, shared.NewValidationError(err.Error(), nil)
		}
		return nil, assemblyReceiptMeta{}, err
	}

	selectedSpaceID, err := uuid.Parse(discRes.SelectedSpaceID)
	if err != nil {
		return nil, assemblyReceiptMeta{}, err
	}

	// Stage 2c: Load canonical Space snapshot inputs on the EXACT same *sql.Tx.
	resolveIn, err := s.ContextPacks.LoadSpaceSnapshotInputsTx(ctx, tx, workspaceID, selectedSpaceID, actor)
	if err != nil {
		return nil, assemblyReceiptMeta{}, err
	}

	// Build Recipe strictly from structured DiscoveryResult buckets (no flattening).
	recipe := contextpacks.Recipe{
		SelectionScope:    discRes.RecommendedScope,
		MaxHops:           req.MaxHops,
		IncludeDeprecated: req.IncludeDeprecated,
	}
	if discRes.RecommendedScope == contextpacks.ScopeDirectives {
		recipe.DirectiveIDs = discRes.DirectiveIDs
	} else {
		recipe.SelectedNodeIDs = discRes.SelectedNodeIDs
	}
	resolveIn.Recipe = recipe
	resolveIn.AcknowledgeTrunc = req.AcknowledgeTruncatedDeps

	// Stage 2d: Pure Context Assembly (existing Resolve engine).
	res, err := contextpacks.Resolve(resolveIn)
	if err != nil {
		if errors.Is(err, contextpacks.ErrEmptySnapshot) || errors.Is(err, contextpacks.ErrStartingNodeNotFound) {
			return nil, assemblyReceiptMeta{}, shared.NewNotFoundError(discovery.ErrNoConfidentContextMatch.Error())
		}
		return nil, assemblyReceiptMeta{}, err
	}

	// Build discovery score map for deterministic Tier 2/3 prioritization.
	scoreMap := make(map[string]float64, len(discRes.NodeMatches))
	for _, nm := range discRes.NodeMatches {
		scoreMap[nm.ID] = nm.Score
	}

	// Stage 2e: Pure Token Prioritization (indivisible dependency units).
	prioRes, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:         res.Payload,
		TokenBudget:     req.TokenBudget,
		DiscoveryScores: scoreMap,
	})
	if err != nil {
		return nil, assemblyReceiptMeta{}, shared.NewValidationError(err.Error(), nil)
	}

	// Stage 2f: Final fail-closed Authorization Projection (exact same helper as WP3).
	projected, directives, filtered := contextpacks.ProjectPayloadForDelivery(prioRes.Payload, func(nodeID, _ uuid.UUID) bool {
		if resolveIn.AuthorizedNodeIDs == nil {
			return true
		}
		return resolveIn.AuthorizedNodeIDs[nodeID]
	})
	if len(projected.Items) == 0 {
		return nil, assemblyReceiptMeta{}, shared.NewNotFoundError(discovery.ErrNoConfidentContextMatch.Error())
	}

	// Filter surviving discovery matches strictly against final authorized sets.
	survivingNodes := make(map[string]bool, len(projected.Items))
	for _, it := range projected.Items {
		survivingNodes[it.NodeID] = true
	}
	survivingDirs := make(map[string]bool, len(directives))
	for _, d := range directives {
		survivingDirs[d.DirectiveID] = true
	}
	filteredMatches := make([]discovery.CandidateMatch, 0, len(discRes.DirectiveMatches)+len(discRes.NodeMatches))
	for _, dm := range discRes.DirectiveMatches {
		if survivingDirs[dm.ID] {
			filteredMatches = append(filteredMatches, dm)
		} else {
			filtered = true
		}
	}
	for _, nm := range discRes.NodeMatches {
		if survivingNodes[nm.ID] {
			filteredMatches = append(filteredMatches, nm)
		} else {
			filtered = true
		}
	}

	// Recompute post-projection token estimate if final authz removed anything.
	tokEst := prioRes.TokenEstimateDTO
	budget := prioRes.Budget
	if filtered {
		tot, mand, opt := 0, 0, 0
		for _, it := range projected.Items {
			// Reuse same char_div_4 heuristic.
			b, _ := contextpacks.CanonicalDigest(it.ContentDoc)
			t := len(b) / 4
			tot += t
			if it.Mandatory {
				mand += t
			} else {
				opt += t
			}
		}
		tokEst.EstimatedTotalTokens = tot
		tokEst.MandatoryTokenEstimate = mand
		tokEst.OptionalTokenEstimate = opt
		budget.Estimated = tot
		budget.Exceeded = budget.Requested > 0 && tot > budget.Requested
	}

	// Stage 2g: Post-projection Delivery Digest.
	_, deliveryDigest := contextpacks.CanonicalDigest(pipelineDigestInput{
		Mode:                 "pipeline",
		ContextSpaceID:       selectedSpaceID.String(),
		Method:               discRes.Method,
		ProfileUsed:          resolvedProfile.ProfileUsed,
		ProfileSource:        resolvedProfile.ProfileSource,
		RecommendedScope:     discRes.RecommendedScope,
		CompletenessState:    projected.CompletenessState,
		Budget:               budget,
		Filtered:             filtered,
		GraphVersion:         resolveIn.GraphVersion,
		SpaceVersion:         resolveIn.SpaceVersion,
		Directives:           directives,
		Items:                projected.Items,
		MandatoryConstraints: projected.MandatoryConstraints,
		Relationships:        projected.Relationships,
		Assets:               projected.Assets,
		Blockers:             projected.Blockers,
		Conflicts:            projected.Conflicts,
		Warnings:             projected.Warnings,
		DiscoveryMatches:     filteredMatches,
	})

	meta := assemblyReceiptMeta{
		spaceID:            selectedSpaceID,
		graphID:            resolveIn.GraphID,
		graphVersion:       resolveIn.GraphVersion,
		spaceVersion:       resolveIn.SpaceVersion,
		removedBudgetCount: len(prioRes.RemovedByBudget),
	}

	return &PipelineDeliveryDTO{
		Mode:                 "pipeline",
		WorkspaceID:          workspaceID.String(),
		ContextSpaceID:       selectedSpaceID.String(),
		GraphID:              resolveIn.GraphID.String(),
		GraphVersion:         resolveIn.GraphVersion,
		SpaceVersion:         resolveIn.SpaceVersion,
		Method:               discRes.Method,
		ProfileUsed:          resolvedProfile.ProfileUsed,
		ProfileSource:        resolvedProfile.ProfileSource,
		RecommendedScope:     discRes.RecommendedScope,
		CompletenessState:    projected.CompletenessState,
		Budget:               budget,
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
		DiscoveryMatches:     filteredMatches,
		TokenEstimate:        tokEst,
	}, meta, nil
}

func (s *Service) recordReceipt(correlationID string, rec receipts.DeliveryReceipt) error {
	if s.Receipts == nil {
		return nil
	}
	_, err := s.Receipts.Record(correlationID, rec)
	if errors.Is(err, receipts.ErrIdempotencyConflict) || errors.Is(err, receipts.ErrIdempotencyResultChanged) {
		return shared.NewConflictError(err.Error())
	}
	// All other persistence errors are best-effort non-fatal (already logged by Writer).
	return nil
}

func buildTraceEntries(matches []discovery.CandidateMatch) []receipts.TraceEntry {
	if len(matches) == 0 {
		return nil
	}
	out := make([]receipts.TraceEntry, 0, len(matches))
	for _, m := range matches {
		if len(out) >= receipts.MaxTraceEntries {
			break
		}
		out = append(out, receipts.TraceEntry{
			Kind:    m.Kind,
			ID:      m.ID,
			Score:   m.Score,
			Reasons: m.Reasons,
		})
	}
	return out
}

func isNoMatchError(err error) bool {
	var appErr *shared.AppError
	if errors.As(err, &appErr) && appErr.Code == shared.CodeNotFound && strings.Contains(appErr.Message, "NO_CONFIDENT_CONTEXT_MATCH") {
		return true
	}
	return errors.Is(err, discovery.ErrNoConfidentContextMatch)
}

func cancelErrorCode(_ error) string {
	return "CONTEXT_CANCELLED"
}

func classifyErrorCode(err error) string {
	var appErr *shared.AppError
	if errors.As(err, &appErr) {
		switch appErr.Code {
		case shared.CodeValidationError, shared.CodeNotFound, shared.CodeInternalError:
			return appErr.Code
		}
	}
	return shared.CodeInternalError
}
