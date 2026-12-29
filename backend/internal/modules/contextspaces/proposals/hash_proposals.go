package proposals

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"sort"

	"github.com/google/uuid"
)

func optUUIDStr(id *uuid.UUID) string {
	if id == nil {
		return ""
	}
	return id.String()
}

// canonicalizeValue recursively sorts map keys so equivalent JSON objects
// always serialize identically regardless of property order.
func canonicalizeValue(v any) any {
	switch x := v.(type) {
	case map[string]any:
		keys := make([]string, 0, len(x))
		for k := range x {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		out := make(map[string]any, len(x))
		for _, k := range keys {
			out[k] = canonicalizeValue(x[k])
		}
		return out
	case []any:
		out := make([]any, len(x))
		for i, elem := range x {
			out[i] = canonicalizeValue(elem)
		}
		return out
	default:
		return v
	}
}

// computePayloadHash returns a deterministic SHA-256 hex digest covering
// target kind, target IDs, operation, base_version, and normalized payload.
func computePayloadHash(
	targetKind string,
	targetNodeID, targetRelID, targetDirID *uuid.UUID,
	operation string,
	baseVersion *int64,
	payload map[string]any,
) string {
	if payload == nil {
		payload = map[string]any{}
	}
	envelope := map[string]any{
		"target_kind":            targetKind,
		"target_node_id":         optUUIDStr(targetNodeID),
		"target_relationship_id": optUUIDStr(targetRelID),
		"target_directive_id":    optUUIDStr(targetDirID),
		"operation":              operation,
		"base_version":           baseVersion,
		"payload":                canonicalizeValue(payload),
	}
	// encoding/json sorts map keys deterministically in Go's standard library.
	raw, _ := json.Marshal(envelope)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}
