package verification

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) Transition(
	ctx context.Context,
	spaceID, graphID, nodeID uuid.UUID,
	action, toState, reason string,
	actorID uuid.UUID,
	actorType secid.ActorType,
	now time.Time,
) (*ContextVerificationRecord, error) {
	var rec ContextVerificationRecord
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := spaces.LockGraphTx(tx, graphID); err != nil {
			return err
		}
		if err := nodes.CheckSpaceActiveTx(tx, spaceID); err != nil {
			return err
		}
		var node nodes.ContextNode
		if err := tx.Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).First(&node).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nodes.ErrNotFound
			}
			return err
		}
		if node.Status == spaces.StatusArchived {
			return nodes.ErrNodeArchived
		}
		fromState := node.VerificationState
		if fromState == "" {
			fromState = "draft"
		}
		updates := map[string]any{
			"verification_state": toState,
			"updated_at":         now,
		}
		if toState == "verified" {
			updates["verified_version"] = node.NodeVersion
		}
		if err := tx.Model(&nodes.ContextNode{}).
			Where("id = ? AND graph_id = ?", node.ID.String(), graphID.String()).
			Updates(updates).Error; err != nil {
			return err
		}
		rec = ContextVerificationRecord{
			ID:             shared.NewID(),
			ContextSpaceID: spaceID,
			NodeID:         nodeID,
			NodeVersion:    node.NodeVersion,
			ContentHash:    node.ContentHash,
			FromState:      fromState,
			ToState:        toState,
			Action:         action,
			Reason:         strings.TrimSpace(reason),
			ActorID:        actorID,
			ActorType:      actorType,
			CreatedAt:      now,
		}
		return tx.Create(&rec).Error
	})
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

func (r *Repository) History(ctx context.Context, spaceID, nodeID uuid.UUID) ([]ContextVerificationRecord, error) {
	var out []ContextVerificationRecord
	err := r.DB.WithContext(ctx).
		Where("context_space_id = ? AND node_id = ?", spaceID.String(), nodeID.String()).
		Order("created_at DESC").
		Find(&out).Error
	return out, err
}
