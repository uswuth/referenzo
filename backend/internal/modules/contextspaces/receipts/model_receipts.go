package receipts

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

const (
	RequestFingerprintVersionV1 = "v1"
	DigestVersionV1             = "v1"
	TaskHashAlgoHMACV1          = "hmac_sha256_ws_v1"
	TaskHashAlgoSHA256V1        = "sha256_norm_v1"
	MaxTraceEntries             = 50
	MaxTraceBytes               = 32768
	DefaultWriteTimeout         = 2 * time.Second
	defaultFingerprintMaxHops   = 2
)

type Status string

const (
	StatusCompleted Status = "completed"
	StatusNoMatch   Status = "no_match"
	StatusCancelled Status = "cancelled"
	StatusFailed    Status = "failed"
)

type DeliveryMode string

const (
	ModePipeline     DeliveryMode = "pipeline"
	ModePackSnapshot DeliveryMode = "pack_snapshot"
	ModePackLive     DeliveryMode = "pack_live"
)

var (
	ErrIdempotencyConflict      = errors.New("IDEMPOTENCY_CONFLICT: idempotency_key already used with a different request_fingerprint")
	ErrIdempotencyResultChanged = errors.New("IDEMPOTENCY_RESULT_CHANGED: idempotency_key matched request_fingerprint but delivery_digest changed")
	ErrInvalidReceipt           = errors.New("VALIDATION_ERROR: invalid delivery receipt")
)

// TraceEntry is a bounded, authorized-only explainability entry.
type TraceEntry struct {
	Kind    string   `json:"kind"` // "directive" | "node"
	ID      string   `json:"id"`
	Score   float64  `json:"score"`
	Reasons []string `json:"reasons"`
}

// DeliveryReceipt represents metadata-only evidence of a single Referenzo
// context assembly / projection operation (never stores content payloads).
type DeliveryReceipt struct {
	ID                        uuid.UUID
	WorkspaceID               uuid.UUID
	ContextSpaceID            *uuid.UUID
	GraphID                   *uuid.UUID
	GraphVersion              *int64
	SpaceVersion              *int64
	ActorID                   uuid.UUID
	ActorType                 secid.ActorType
	AgentID                   *uuid.UUID
	DeliveryMode              DeliveryMode
	PackID                    *uuid.UUID
	SnapshotVersion           *int64
	IdempotencyKey            *string
	RequestFingerprintVersion string
	RequestFingerprint        string
	Status                    Status
	ErrorCode                 string
	TaskHash                  string
	TaskHashAlgo              string
	DiscoveryMethod           string
	ProfileUsed               string
	ProfileSource             string
	RecommendedScope          string
	CompletenessState         string
	BudgetRequested           int
	BudgetEstimated           int
	BudgetExceeded            bool
	BudgetTrimmed             bool
	EstimatorVersion          string
	Filtered                  bool
	RemovedBudgetCount        int
	DeliveredNodeCount        int
	DeliveredRelCount         int
	DigestVersion             string
	DeliveryDigest            string
	DiscoveryTrace            []TraceEntry
	RecordedAt                time.Time
	CompletedAt               *time.Time
	DurationMs                int
}

// RecordResult distinguishes fresh inserts, idempotent reuse, and best-effort
// telemetry persistence failures (so callers never misreport DB outage as
// durable idempotency).
type RecordResult struct {
	ReceiptID uuid.UUID
	Reused    bool
	Persisted bool
}

// ReceiptWriter is the single shared persistence abstraction used by both the
// Context Pipeline and Context Pack retrieval paths.
type ReceiptWriter interface {
	Record(correlationID string, rec DeliveryReceipt) (RecordResult, error)
}

// FingerprintInput captures canonicalized, defaulted request parameters.
type FingerprintInput struct {
	DeliveryMode      DeliveryMode `json:"delivery_mode"`
	SpaceID           string       `json:"space_id,omitempty"`
	PackID            string       `json:"pack_id,omitempty"`
	PackKey           string       `json:"pack_key,omitempty"`
	SnapshotVersion   int64        `json:"snapshot_version,omitempty"`
	TaskHash          string       `json:"task_hash,omitempty"`
	DirectiveIDs      []string     `json:"directive_ids,omitempty"`
	NodeIDs           []string     `json:"node_ids,omitempty"`
	Tags              []string     `json:"tags,omitempty"`
	Profile           string       `json:"profile,omitempty"`
	TokenBudget       int          `json:"token_budget"`
	MaxHops           int          `json:"max_hops"`
	IncludeDeprecated bool         `json:"include_deprecated"`
}

// ComputeRequestFingerprintV1 normalizes omitted vs. defaulted fields before
// hashing with shared.CanonicalDigest.
func ComputeRequestFingerprintV1(in FingerprintInput) string {
	if in.MaxHops <= 0 {
		in.MaxHops = defaultFingerprintMaxHops
	}
	if in.TokenBudget < 0 {
		in.TokenBudget = 0
	}
	in.Profile = strings.ToLower(strings.TrimSpace(in.Profile))
	_, digest := shared.CanonicalDigest(in)
	return digest
}

// ComputeTaskHash returns workspace-scoped HMAC-SHA256 when wsSecret is
// provided, or plain SHA-256 (explicitly pseudonymous, not anonymized).
func ComputeTaskHash(normalizedTask string, wsSecret []byte) (string, string) {
	t := strings.TrimSpace(strings.ToLower(normalizedTask))
	if t == "" {
		return "", ""
	}
	if len(wsSecret) > 0 {
		mac := hmac.New(sha256.New, wsSecret)
		mac.Write([]byte(t))
		return "hmac-sha256:" + hex.EncodeToString(mac.Sum(nil)), TaskHashAlgoHMACV1
	}
	sum := sha256.Sum256([]byte(t))
	return "sha256:" + hex.EncodeToString(sum[:]), TaskHashAlgoSHA256V1
}
