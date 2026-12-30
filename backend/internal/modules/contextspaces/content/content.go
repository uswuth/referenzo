package content

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
)

const CurrentSchemaVersion = 1

var (
	ErrUnsupportedComponentType = errors.New("unsupported component type")
	ErrInvalidComponent         = errors.New("invalid component payload")
	ErrDuplicateComponentID     = errors.New("duplicate component id")
)

type ComponentType string

const (
	TypeMarkdown     ComponentType = "markdown"
	TypeRule         ComponentType = "rule"
	TypeTypography   ComponentType = "typography"
	TypeColorPalette ComponentType = "color_palette"
	TypeImage        ComponentType = "image"
	TypeVideo        ComponentType = "video"
	TypeAudio        ComponentType = "audio"
	TypeSVG          ComponentType = "svg"
	TypeAnimation    ComponentType = "animation"
	TypeCode         ComponentType = "code"
	TypeReference    ComponentType = "reference"
)

var allowedComponentTypes = map[ComponentType]struct{}{
	TypeMarkdown:     {},
	TypeRule:         {},
	TypeTypography:   {},
	TypeColorPalette: {},
	TypeImage:        {},
	TypeVideo:        {},
	TypeAudio:        {},
	TypeSVG:          {},
	TypeAnimation:    {},
	TypeCode:         {},
	TypeReference:    {},
}

var allowedRulePolarities = map[string]struct{}{
	"must": {}, "must_not": {}, "should": {}, "should_not": {}, "info": {},
}

var allowedInheritancePolicies = map[string]struct{}{
	"always_inherit": {}, "contextual": {}, "explicit_only": {}, "opt_in": {}, "excluded": {},
}

var allowedCodePreviewModes = map[string]struct{}{
	"none": {}, "syntax_highlight": {}, "sandboxed_preview": {},
}

// Component is a single ordered block inside a node's canonical ContentDocument.
type Component struct {
	ID    string         `json:"id"`
	Type  ComponentType  `json:"type"`
	Order int            `json:"order"`
	Data  map[string]any `json:"data"`
}

// Document is the canonical versioned content document stored in context_nodes.content_doc.
// Schema version is stored exclusively in the content_schema_version column.
type Document struct {
	Components []Component `json:"components"`
}

// AssetRef identifies an asset referenced by a media/SVG component inside a document.
type AssetRef struct {
	AssetID     uuid.UUID
	ComponentID uuid.UUID
}

// RuleEntry is an extracted rule component used by retrieval and conflict detection.
type RuleEntry struct {
	ComponentID string `json:"component_id"`
	Polarity    string `json:"polarity"`
	Policy      string `json:"policy"`
	Statement   string `json:"statement"`
}

func IsValidInheritancePolicy(p string) bool {
	_, ok := allowedInheritancePolicies[p]
	return ok
}

func IsValidComponentType(t ComponentType) bool {
	_, ok := allowedComponentTypes[t]
	return ok
}

func EmptyDocument() Document {
	return Document{Components: []Component{}}
}

// FromDescription synthesizes a canonical single-component markdown document
// from a legacy plain description string.
func FromDescription(description string) Document {
	trimmed := strings.TrimSpace(description)
	if trimmed == "" {
		return EmptyDocument()
	}
	return Document{
		Components: []Component{
			{
				ID:    uuid.Must(uuid.NewV7()).String(),
				Type:  TypeMarkdown,
				Order: 0,
				Data:  map[string]any{"body": description},
			},
		},
	}
}

// Validate checks every component against the server-owned closed registry.
func Validate(doc Document) error {
	seen := make(map[string]struct{}, len(doc.Components))
	for i, c := range doc.Components {
		if !IsValidComponentType(c.Type) {
			return fmt.Errorf("%w: %s", ErrUnsupportedComponentType, c.Type)
		}
		if strings.TrimSpace(c.ID) == "" {
			return fmt.Errorf("%w: component[%d] missing id", ErrInvalidComponent, i)
		}
		if _, err := uuid.Parse(c.ID); err != nil {
			return fmt.Errorf("%w: component[%d] id must be a valid UUID", ErrInvalidComponent, i)
		}
		if _, dup := seen[c.ID]; dup {
			return fmt.Errorf("%w: %s", ErrDuplicateComponentID, c.ID)
		}
		seen[c.ID] = struct{}{}
		if c.Order < 0 {
			return fmt.Errorf("%w: component[%d] order must be >= 0", ErrInvalidComponent, i)
		}
		if c.Data == nil {
			return fmt.Errorf("%w: component[%d] data is required", ErrInvalidComponent, i)
		}
		if err := validateComponentData(c); err != nil {
			return fmt.Errorf("%w: component[%d] (%s): %s", ErrInvalidComponent, i, c.Type, err.Error())
		}
	}
	return nil
}

func validateComponentData(c Component) error {
	switch c.Type {
	case TypeMarkdown:
		if _, ok := c.Data["body"].(string); !ok {
			return errors.New("body string is required")
		}
	case TypeRule:
		polarity, ok := c.Data["polarity"].(string)
		if !ok {
			return errors.New("polarity string is required")
		}
		if _, valid := allowedRulePolarities[polarity]; !valid {
			return fmt.Errorf("invalid polarity %q", polarity)
		}
		policy, ok := c.Data["policy"].(string)
		if !ok {
			return errors.New("policy string is required")
		}
		if !IsValidInheritancePolicy(policy) {
			return fmt.Errorf("invalid inheritance policy %q", policy)
		}
		stmt, ok := c.Data["statement"].(string)
		if !ok || strings.TrimSpace(stmt) == "" {
			return errors.New("statement string is required")
		}
	case TypeImage, TypeVideo, TypeAudio, TypeSVG:
		rawID, ok := c.Data["asset_id"].(string)
		if !ok || strings.TrimSpace(rawID) == "" {
			return errors.New("asset_id UUID is required")
		}
		if _, err := uuid.Parse(rawID); err != nil {
			return errors.New("asset_id must be a valid UUID")
		}
	case TypeCode:
		if _, ok := c.Data["code"].(string); !ok {
			return errors.New("code string is required")
		}
		if mode, ok := c.Data["preview_mode"].(string); ok && mode != "" {
			if _, valid := allowedCodePreviewModes[mode]; !valid {
				return fmt.Errorf("invalid preview_mode %q", mode)
			}
		}
	}
	return nil
}

// MarshalCanonical serializes a Document into deterministic JSON (encoding/json
// sorts map keys lexicographically).
func MarshalCanonical(doc Document) ([]byte, error) {
	if doc.Components == nil {
		doc.Components = []Component{}
	}
	return json.Marshal(doc)
}

// Hash computes the SHA-256 hex digest of the canonical JSON representation.
func Hash(doc Document) (string, error) {
	b, err := MarshalCanonical(doc)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:]), nil
}

// ExtractAssetRefs returns all stable asset_id references inside media/SVG components.
func ExtractAssetRefs(doc Document) []AssetRef {
	refs := make([]AssetRef, 0)
	for _, c := range doc.Components {
		switch c.Type {
		case TypeImage, TypeVideo, TypeAudio, TypeSVG:
			rawID, ok := c.Data["asset_id"].(string)
			if !ok {
				continue
			}
			assetID, err := uuid.Parse(rawID)
			if err != nil {
				continue
			}
			compID, err := uuid.Parse(c.ID)
			if err != nil {
				continue
			}
			refs = append(refs, AssetRef{AssetID: assetID, ComponentID: compID})
		}
	}
	return refs
}

// ExtractRules extracts structured rule components for inheritance and conflict detection.
func ExtractRules(doc Document) []RuleEntry {
	rules := make([]RuleEntry, 0)
	for _, c := range doc.Components {
		if c.Type != TypeRule {
			continue
		}
		polarity, _ := c.Data["polarity"].(string)
		policy, _ := c.Data["policy"].(string)
		stmt, _ := c.Data["statement"].(string)
		if strings.TrimSpace(stmt) == "" {
			continue
		}
		rules = append(rules, RuleEntry{
			ComponentID: c.ID,
			Polarity:    polarity,
			Policy:      policy,
			Statement:   stmt,
		})
	}
	return rules
}

// ExtractPlainText returns concatenated text from markdown, rule, and code components
// for lightweight task-aware relevance scoring and token budgeting.
func ExtractPlainText(doc Document) string {
	var b strings.Builder
	for _, c := range doc.Components {
		switch c.Type {
		case TypeMarkdown:
			if s, ok := c.Data["body"].(string); ok {
				b.WriteString(s)
				b.WriteByte('\n')
			}
		case TypeRule:
			if s, ok := c.Data["statement"].(string); ok {
				b.WriteString(s)
				b.WriteByte('\n')
			}
		case TypeCode:
			if s, ok := c.Data["code"].(string); ok {
				b.WriteString(s)
				b.WriteByte('\n')
			}
		}
	}
	return strings.TrimSpace(b.String())
}

// Parse decodes raw JSON bytes into a Document.
func Parse(raw []byte) (Document, error) {
	if len(raw) == 0 {
		return EmptyDocument(), nil
	}
	var doc Document
	if err := json.Unmarshal(raw, &doc); err != nil {
		return Document{}, fmt.Errorf("%w: %v", ErrInvalidComponent, err)
	}
	if doc.Components == nil {
		doc.Components = []Component{}
	}
	return doc, nil
}
