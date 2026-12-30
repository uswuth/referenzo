package proposals

import (
	"testing"

	"github.com/google/uuid"
)

func TestComputePayloadHashCanonicalAndSensitive(t *testing.T) {
	nodeID := uuid.New()
	v1 := int64(1)
	v2 := int64(2)

	h1 := computePayloadHash("node", &nodeID, nil, nil, "update", &v1, map[string]any{
		"name": "Alpha",
		"content_doc": map[string]any{
			"b": 2,
			"a": 1,
		},
	})
	h2 := computePayloadHash("node", &nodeID, nil, nil, "update", &v1, map[string]any{
		"content_doc": map[string]any{
			"a": 1,
			"b": 2,
		},
		"name": "Alpha",
	})
	if h1 != h2 {
		t.Fatalf("expected identical hash for reordered map keys: %s != %s", h1, h2)
	}

	hDiffPayload := computePayloadHash("node", &nodeID, nil, nil, "update", &v1, map[string]any{
		"name": "Beta",
	})
	if h1 == hDiffPayload {
		t.Fatalf("expected different hash for different payload")
	}

	hDiffVersion := computePayloadHash("node", &nodeID, nil, nil, "update", &v2, map[string]any{
		"name": "Alpha",
		"content_doc": map[string]any{
			"a": 1,
			"b": 2,
		},
	})
	if h1 == hDiffVersion {
		t.Fatalf("expected different hash for different base_version")
	}
}
