package nodes

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/content"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

// ChangeCategory classifies every node mutation for revision history and
// verification invalidation rules.
const (
	ChangeSemantic     = "semantic"
	ChangeStructural   = "structural"
	ChangePresentation = "presentation"
	ChangeLifecycle    = "lifecycle"
)

// RecordRevisionTx appends an immutable revision row inside an active graph-locked transaction.
func RecordRevisionTx(
	tx *gorm.DB,
	node *ContextNode,
	changeCategory string,
	changeSummary string,
	actorID uuid.UUID,
	actorType secid.ActorType,
	now time.Time,
) error {
	var graphVersion int64
	if err := tx.Raw("SELECT graph_version FROM context_graphs WHERE id = ?", node.GraphID.String()).Scan(&graphVersion).Error; err != nil {
		return err
	}
	if graphVersion < 1 {
		graphVersion = 1
	}
	docStr := node.ContentDoc
	if docStr == "" {
		docStr = `{"components":[]}`
	}
	nodeVer := node.NodeVersion
	if nodeVer < 1 {
		nodeVer = 1
	}
	schemaVer := node.ContentSchemaVersion
	if schemaVer < 1 {
		schemaVer = 1
	}
	policy := node.InheritancePolicy
	if policy == "" {
		policy = "contextual"
	}

	return tx.Exec(`
		INSERT INTO context_node_revisions (
			id, context_space_id, graph_id, node_id, node_version, graph_version,
			name, node_type, summary, content_doc, content_schema_version, content_hash,
			inheritance_policy, change_category, change_summary, changed_by, changed_by_type, created_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		shared.NewID().String(),
		node.ContextSpaceID.String(),
		node.GraphID.String(),
		node.ID.String(),
		nodeVer,
		graphVersion,
		node.Name,
		string(node.NodeType),
		node.Summary,
		docStr,
		schemaVer,
		node.ContentHash,
		policy,
		changeCategory,
		changeSummary,
		actorID.String(),
		string(actorType),
		now,
	).Error
}

// RecordInitialProvenanceTx creates the baseline provenance entry for a newly created node revision.
func RecordInitialProvenanceTx(
	tx *gorm.DB,
	node *ContextNode,
	originType string,
	note string,
	actorID uuid.UUID,
	actorType secid.ActorType,
	now time.Time,
) error {
	if originType == "" {
		if actorType == secid.ActorAgent {
			originType = "agent"
		} else {
			originType = "user"
		}
	}
	nodeVer := node.NodeVersion
	if nodeVer < 1 {
		nodeVer = 1
	}
	return tx.Exec(`
		INSERT INTO context_provenance_records (
			id, context_space_id, node_id, node_version, origin_type,
			note, actor_id, actor_type, created_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		shared.NewID().String(),
		node.ContextSpaceID.String(),
		node.ID.String(),
		nodeVer,
		originType,
		note,
		actorID.String(),
		string(actorType),
		now,
	).Error
}

// SyncAssetReferencesTx replaces a node's context_asset_references rows to match
// the asset_id references inside its canonical ContentDoc. Cross-space asset IDs
// are rejected by PostgreSQL composite FK fk_asset_ref_asset.
func SyncAssetReferencesTx(tx *gorm.DB, spaceID, nodeID uuid.UUID, doc content.Document, now time.Time) error {
	if err := tx.Exec("DELETE FROM context_asset_references WHERE node_id = ?", nodeID.String()).Error; err != nil {
		return err
	}
	refs := content.ExtractAssetRefs(doc)
	for _, ref := range refs {
		if err := tx.Exec(`
			INSERT INTO context_asset_references (context_space_id, asset_id, node_id, component_id, created_at)
			VALUES (?, ?, ?, ?, ?)
		`, spaceID.String(), ref.AssetID.String(), nodeID.String(), ref.ComponentID.String(), now).Error; err != nil {
			return err
		}
	}
	return nil
}

// AutoInvalidateVerificationTx transitions a node from 'verified' to 'needs_review'
// and appends an auto_invalidate record in context_verification_records.
func AutoInvalidateVerificationTx(
	tx *gorm.DB,
	node *ContextNode,
	reason string,
	actorID uuid.UUID,
	actorType secid.ActorType,
	now time.Time,
) error {
	if node.VerificationState != "verified" {
		return nil
	}
	if err := tx.Model(&ContextNode{}).
		Where("id = ? AND graph_id = ?", node.ID.String(), node.GraphID.String()).
		Updates(map[string]any{
			"verification_state": "needs_review",
			"updated_at":         now,
		}).Error; err != nil {
		return err
	}
	node.VerificationState = "needs_review"
	return tx.Exec(`
		INSERT INTO context_verification_records (
			id, context_space_id, node_id, node_version, content_hash,
			from_state, to_state, action, reason, actor_id, actor_type, created_at
		) VALUES (?, ?, ?, ?, ?, 'verified', 'needs_review', 'auto_invalidate', ?, ?, ?, ?)
	`,
		shared.NewID().String(),
		node.ContextSpaceID.String(),
		node.ID.String(),
		node.NodeVersion,
		node.ContentHash,
		reason,
		actorID.String(),
		string(actorType),
		now,
	).Error
}

// CheckSpaceActiveTx returns spaces.ErrArchived if the owning Context Space is archived.
func CheckSpaceActiveTx(tx *gorm.DB, spaceID uuid.UUID) error {
	var status string
	if err := tx.Raw("SELECT status FROM context_spaces WHERE id = ?", spaceID.String()).Scan(&status).Error; err != nil {
		return err
	}
	if status == "" {
		return spaces.ErrNotFound
	}
	if status == string(spaces.StatusArchived) {
		return spaces.ErrArchived
	}
	return nil
}

// CheckDirectiveActiveTx returns ErrDirectiveArchived if directiveID is non-nil and archived.
func CheckDirectiveActiveTx(tx *gorm.DB, directiveID *uuid.UUID) error {
	if directiveID == nil {
		return nil
	}
	var status string
	if err := tx.Raw("SELECT status FROM context_directives WHERE id = ?", directiveID.String()).Scan(&status).Error; err != nil {
		return err
	}
	if status == "" {
		return ErrDirectiveNotFound
	}
	if status == string(spaces.StatusArchived) {
		return ErrDirectiveArchived
	}
	return nil
}

type revisionRow struct {
	ID                   uuid.UUID
	ContextSpaceID       uuid.UUID
	GraphID              uuid.UUID
	NodeID               uuid.UUID
	NodeVersion          int64
	GraphVersion         int64
	Name                 string
	NodeType             string
	Summary              string
	ContentDoc           string
	ContentSchemaVersion int
	ContentHash          string
	InheritancePolicy    string
	ChangeCategory       string
	ChangeSummary        string
	ChangedBy            uuid.UUID
	ChangedByType        string
	CreatedAt            time.Time
}

func (r revisionRow) toDTO() RevisionDTO {
	var doc map[string]any
	_ = json.Unmarshal([]byte(r.ContentDoc), &doc)
	if doc == nil {
		doc = map[string]any{"components": []any{}}
	}
	return RevisionDTO{
		ID:                   r.ID.String(),
		ContextSpaceID:       r.ContextSpaceID.String(),
		GraphID:              r.GraphID.String(),
		NodeID:               r.NodeID.String(),
		NodeVersion:          r.NodeVersion,
		GraphVersion:         r.GraphVersion,
		Name:                 r.Name,
		NodeType:             r.NodeType,
		Summary:              r.Summary,
		ContentDoc:           doc,
		ContentSchemaVersion: r.ContentSchemaVersion,
		ContentHash:          r.ContentHash,
		InheritancePolicy:    r.InheritancePolicy,
		ChangeCategory:       r.ChangeCategory,
		ChangeSummary:        r.ChangeSummary,
		ChangedBy:            r.ChangedBy.String(),
		ChangedByType:        r.ChangedByType,
		CreatedAt:            r.CreatedAt,
	}
}

func (r *Repository) ListRevisions(ctx context.Context, graphID, nodeID uuid.UUID) ([]RevisionDTO, error) {
	var rows []revisionRow
	err := r.DB.WithContext(ctx).Raw(`
		SELECT id, context_space_id, graph_id, node_id, node_version, graph_version,
		       name, node_type, summary, content_doc::text AS content_doc,
		       content_schema_version, content_hash, inheritance_policy,
		       change_category, change_summary, changed_by, changed_by_type, created_at
		FROM context_node_revisions
		WHERE graph_id = ? AND node_id = ?
		ORDER BY node_version DESC
	`, graphID.String(), nodeID.String()).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]RevisionDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.toDTO())
	}
	return out, nil
}

func (r *Repository) GetRevision(ctx context.Context, graphID, nodeID uuid.UUID, version int64) (*RevisionDTO, error) {
	var row revisionRow
	err := r.DB.WithContext(ctx).Raw(`
		SELECT id, context_space_id, graph_id, node_id, node_version, graph_version,
		       name, node_type, summary, content_doc::text AS content_doc,
		       content_schema_version, content_hash, inheritance_policy,
		       change_category, change_summary, changed_by, changed_by_type, created_at
		FROM context_node_revisions
		WHERE graph_id = ? AND node_id = ? AND node_version = ?
		LIMIT 1
	`, graphID.String(), nodeID.String(), version).Take(&row).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	dto := row.toDTO()
	return &dto, nil
}
