package relationships

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
)

var (
	ErrNotFound = errors.New("relationship not found")
	ErrSelfLoop = errors.New("relationship cannot reference the same node")
	ErrCycle    = errors.New("relationship creates a cycle")
	ErrArchived = errors.New("one or both endpoint nodes are archived")
)

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

// wouldCreateCycleTx checks if adding edge source -> target of type rt creates
// a directed cycle inside graphID. Caller MUST hold LockGraphTx.
func wouldCreateCycleTx(tx *gorm.DB, graphID, sourceID, targetID uuid.UUID, rt RelationshipType) (bool, error) {
	var reachable int
	err := tx.Raw(`
		WITH RECURSIVE reach(node_id) AS (
			SELECT ?::uuid
			UNION
			SELECT r.target_node_id
			FROM context_relationships r
			JOIN reach ON r.source_node_id = reach.node_id
			WHERE r.graph_id = ?::uuid AND r.relationship_type = ?
		)
		SELECT count(*) FROM reach WHERE node_id = ?::uuid
	`, targetID.String(), graphID.String(), string(rt), sourceID.String()).Scan(&reachable).Error
	if err != nil {
		return false, err
	}
	return reachable > 0, nil
}

func (r *Repository) Create(ctx context.Context, rel *ContextRelationship) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if rel.SourceNodeID == rel.TargetNodeID {
			return ErrSelfLoop
		}
		if err := spaces.LockGraphTx(tx, rel.GraphID); err != nil {
			return err
		}
		if err := nodes.CheckSpaceActiveTx(tx, rel.ContextSpaceID); err != nil {
			return err
		}
		var endpoints []nodes.ContextNode
		if err := tx.Where("graph_id = ? AND id IN ?", rel.GraphID.String(), []string{rel.SourceNodeID.String(), rel.TargetNodeID.String()}).
			Find(&endpoints).Error; err != nil {
			return err
		}
		if len(endpoints) != 2 {
			return nodes.ErrNotFound
		}
		for _, ep := range endpoints {
			if ep.Status == spaces.StatusArchived {
				return ErrArchived
			}
			if err := nodes.CheckDirectiveActiveTx(tx, ep.DirectiveID); err != nil {
				return err
			}
		}
		if RequiresAcyclic(rel.RelationshipType) {
			hasCycle, err := wouldCreateCycleTx(tx, rel.GraphID, rel.SourceNodeID, rel.TargetNodeID, rel.RelationshipType)
			if err != nil {
				return err
			}
			if hasCycle {
				return ErrCycle
			}
		}
		if err := tx.Create(rel).Error; err != nil {
			return err
		}
		return spaces.BumpGraphVersionTx(tx, rel.GraphID, rel.CreatedAt)
	})
}

func (r *Repository) List(ctx context.Context, graphID uuid.UUID, nodeID *uuid.UUID, rt *RelationshipType, direction string) ([]ContextRelationship, error) {
	q := r.DB.WithContext(ctx).Where("graph_id = ?", graphID.String())
	if nodeID != nil {
		switch direction {
		case "outgoing":
			q = q.Where("source_node_id = ?", nodeID.String())
		case "incoming":
			q = q.Where("target_node_id = ?", nodeID.String())
		default:
			q = q.Where("source_node_id = ? OR target_node_id = ?", nodeID.String(), nodeID.String())
		}
	}
	if rt != nil {
		q = q.Where("relationship_type = ?", string(*rt))
	}
	var out []ContextRelationship
	err := q.Order("created_at ASC").Find(&out).Error
	return out, err
}

func (r *Repository) FindByID(ctx context.Context, graphID, relID uuid.UUID) (*ContextRelationship, error) {
	var rel ContextRelationship
	err := r.DB.WithContext(ctx).Where("id = ? AND graph_id = ?", relID.String(), graphID.String()).First(&rel).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &rel, nil
}

func (r *Repository) Update(ctx context.Context, graphID, relID uuid.UUID, fields map[string]any, now time.Time) (*ContextRelationship, error) {
	var updated ContextRelationship
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := spaces.LockGraphTx(tx, graphID); err != nil {
			return err
		}
		var current ContextRelationship
		if err := tx.Where("id = ? AND graph_id = ?", relID.String(), graphID.String()).First(&current).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := nodes.CheckSpaceActiveTx(tx, current.ContextSpaceID); err != nil {
			return err
		}
		fields["relationship_version"] = gorm.Expr("relationship_version + 1")
		fields["updated_at"] = now
		if err := tx.Model(&ContextRelationship{}).Where("id = ?", relID.String()).Updates(fields).Error; err != nil {
			return err
		}
		if err := spaces.BumpGraphVersionTx(tx, graphID, now); err != nil {
			return err
		}
		return tx.Where("id = ?", relID.String()).First(&updated).Error
	})
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (r *Repository) Delete(ctx context.Context, graphID, relID uuid.UUID, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := spaces.LockGraphTx(tx, graphID); err != nil {
			return err
		}
		var current ContextRelationship
		if err := tx.Where("id = ? AND graph_id = ?", relID.String(), graphID.String()).First(&current).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := nodes.CheckSpaceActiveTx(tx, current.ContextSpaceID); err != nil {
			return err
		}
		if err := tx.Where("id = ? AND graph_id = ?", relID.String(), graphID.String()).Delete(&ContextRelationship{}).Error; err != nil {
			return err
		}
		return spaces.BumpGraphVersionTx(tx, graphID, now)
	})
}
