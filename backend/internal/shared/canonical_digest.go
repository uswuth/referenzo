package shared

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"sort"
)

// CanonicalDigest returns a deterministic canonical JSON representation (UTF-8,
// lexicographically sorted object keys across structs and nested maps, no
// insignificant whitespace, empty arrays preserved as []) and its sha256: digest.
func CanonicalDigest(payload any) (string, string) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return "{}", "sha256:" + hex.EncodeToString(sha256.New().Sum(nil))
	}
	canonical := canonicalizeJSON(raw)
	sum := sha256.Sum256(canonical)
	return string(canonical), "sha256:" + hex.EncodeToString(sum[:])
}

func canonicalizeJSON(raw []byte) []byte {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return raw
	}
	var out bytes.Buffer
	writeCanonicalValue(&out, v)
	return out.Bytes()
}

func writeCanonicalValue(buf *bytes.Buffer, v any) {
	switch val := v.(type) {
	case map[string]any:
		keys := make([]string, 0, len(val))
		for k := range val {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		buf.WriteByte('{')
		for i, k := range keys {
			if i > 0 {
				buf.WriteByte(',')
			}
			kb, _ := json.Marshal(k)
			buf.Write(kb)
			buf.WriteByte(':')
			writeCanonicalValue(buf, val[k])
		}
		buf.WriteByte('}')
	case []any:
		buf.WriteByte('[')
		for i, elem := range val {
			if i > 0 {
				buf.WriteByte(',')
			}
			writeCanonicalValue(buf, elem)
		}
		buf.WriteByte(']')
	default:
		b, _ := json.Marshal(val)
		buf.Write(b)
	}
}
