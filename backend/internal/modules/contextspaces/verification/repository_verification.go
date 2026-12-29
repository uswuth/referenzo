package verification

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

var ErrDirectiveArchived = errors.New("directive is archived")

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
		if node.DirectiveID != nil {
			var dirStatus string
			if err := tx.Raw("SELECT status FROM context_directives WHERE id = ? AND context_space_id = ?", node.DirectiveID.String(), spaceID.String()).Scan(&dirStatus).Error; err != nil {
				return err
			}
			if dirStatus == string(spaces.StatusArchived) {
				return ErrDirectiveArchived
			}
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
		Order("created_at DESC, id DESC").
		Find(&out).Error
	return out, err
}

type queueRow struct {
	NodeID            uuid.UUID
	GraphID           uuid.UUID
	ContextSpaceID    uuid.UUID
	DirectiveID       *uuid.UUID
	DirectiveName     *string
	IsMasterNode      bool
	NodeType          string
	Name              string
	Slug              string
	Summary           string
	NodeVersion       int64
	VerifiedVersion   *int64
	ContentHash       string
	VerificationState string
	PendingSince      time.Time

	LatestVerID          *uuid.UUID
	LatestVerNodeVersion *int64
	LatestVerContentHash *string
	LatestVerFromState   *string
	LatestVerToState     *string
	LatestVerAction      *string
	LatestVerReason      *string
	LatestVerActorID     *uuid.UUID
	LatestVerActorType   *string
	LatestVerCreatedAt   *time.Time

	LatestProvID            *uuid.UUID
	LatestProvOriginType    *string
	LatestProvSourceNodeID  *uuid.UUID
	LatestProvSourceNodeVer *int64
	LatestProvSourceURI     *string
	LatestProvSourceRef     *string
	LatestProvSourceHash    *string
	LatestProvNote          *string
	LatestProvActorID       *uuid.UUID
	LatestProvActorType     *string
	LatestProvCreatedAt     *time.Time
}

// ListReviewQueue returns a read-only, deterministically ordered page of active
// needs_review nodes in a Context Space (excluding archived nodes and nodes under
// archived Directives). Authorization uses the canonical access.ListForPrincipalTx
// + access.ResolveEffect deny-wins evaluator before computing total and pagination.
func (r *Repository) ListReviewQueue(
	ctx context.Context,
	workspaceID, spaceID uuid.UUID,
	actor secid.Actor,
	filter QueueFilter,
) (*QueuePageDTO, error) {
	limit, offset := shared.NormalizePagination(filter.Limit, filter.Offset, DefaultQueueLimit, MaxQueueLimit)

	var spaceStatus string
	res := r.DB.WithContext(ctx).Raw(
		"SELECT status FROM context_spaces WHERE workspace_id = ? AND id = ?",
		workspaceID.String(), spaceID.String(),
	).Scan(&spaceStatus)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, spaces.ErrNotFound
	}
	if spaceStatus == string(spaces.StatusArchived) {
		return nil, spaces.ErrArchived
	}

	var grants []access.ContextAccessGrant
	if actor.Type != secid.ActorAdmin {
		var err error
		grants, err = access.ListForPrincipalTx(
			r.DB.WithContext(ctx),
			workspaceID,
			spaceID,
			actor.Type,
			actor.ID,
			string(CapVerificationRead),
		)
		if err != nil {
			return nil, err
		}
	}

	args := []any{spaceID.String()}
	extraWhere := ""
	if filter.DirectiveID != nil {
		extraWhere += " AND n.directive_id = ?"
		args = append(args, filter.DirectiveID.String())
	}
	if filter.NodeType != "" {
		extraWhere += " AND n.node_type = ?"
		args = append(args, filter.NodeType)
	}

	query := `
		SELECT
			n.id AS node_id,
			n.graph_id,
			n.context_space_id,
			n.directive_id,
			d.name AS directive_name,
			n.is_master_node,
			n.node_type,
			n.name,
			n.slug,
			n.summary,
			n.node_version,
			n.verified_version,
			n.content_hash,
			n.verification_state,
			COALESCE(pv.created_at, n.updated_at) AS pending_since,
			lv.id AS latest_ver_id,
			lv.node_version AS latest_ver_node_version,
			lv.content_hash AS latest_ver_content_hash,
			lv.from_state AS latest_ver_from_state,
			lv.to_state AS latest_ver_to_state,
			lv.action AS latest_ver_action,
			lv.reason AS latest_ver_reason,
			lv.actor_id AS latest_ver_actor_id,
			lv.actor_type AS latest_ver_actor_type,
			lv.created_at AS latest_ver_created_at,
			lp.id AS latest_prov_id,
			lp.origin_type AS latest_prov_origin_type,
			lp.source_node_id AS latest_prov_source_node_id,
			lp.source_node_version AS latest_prov_source_node_ver,
			lp.source_uri AS latest_prov_source_uri,
			lp.source_ref AS latest_prov_source_ref,
			lp.source_hash AS latest_prov_source_hash,
			lp.note AS latest_prov_note,
			lp.actor_id AS latest_prov_actor_id,
			lp.actor_type AS latest_prov_actor_type,
			lp.created_at AS latest_prov_created_at
		FROM context_nodes n
		LEFT JOIN context_directives d ON d.id = n.directive_id
		LEFT JOIN LATERAL (
			SELECT v.created_at
			FROM context_verification_records v
			WHERE v.context_space_id = n.context_space_id
			  AND v.node_id = n.id
			  AND v.to_state = 'needs_review'
			ORDER BY v.created_at DESC, v.id DESC
			LIMIT 1
		) pv ON true
		LEFT JOIN LATERAL (
			SELECT v.id, v.node_version, v.content_hash, v.from_state, v.to_state,
			       v.action, v.reason, v.actor_id, v.actor_type, v.created_at
			FROM context_verification_records v
			WHERE v.context_space_id = n.context_space_id
			  AND v.node_id = n.id
			ORDER BY v.created_at DESC, v.id DESC
			LIMIT 1
		) lv ON true
		LEFT JOIN LATERAL (
			SELECT p.id, p.origin_type, p.source_node_id, p.source_node_version,
			       p.source_uri, p.source_ref, p.source_hash, p.note,
			       p.actor_id, p.actor_type, p.created_at
			FROM context_provenance_records p
			WHERE p.context_space_id = n.context_space_id
			  AND p.node_id = n.id
			  AND p.node_version = n.node_version
			ORDER BY p.created_at DESC, p.id DESC
			LIMIT 1
		) lp ON true
		WHERE n.context_space_id = ?
		  AND n.status = 'active'
		  AND n.verification_state = 'needs_review'
		  AND (n.directive_id IS NULL OR d.status = 'active')` + extraWhere + `
		ORDER BY COALESCE(pv.created_at, n.updated_at) ASC, n.id ASC`

	var rows []queueRow
	if err := r.DB.WithContext(ctx).Raw(query, args...).Scan(&rows).Error; err != nil {
		return nil, err
	}

	authorized := make([]queueRow, 0, len(rows))
	for i := range rows {
		if actor.Type != secid.ActorAdmin {
			if !access.ResolveEffect(true, grants, spaceID, rows[i].DirectiveID, rows[i].NodeID) {
				continue
			}
		}
		authorized = append(authorized, rows[i])
	}

	total := int64(len(authorized))
	start := offset
	if start > len(authorized) {
		start = len(authorized)
	}
	end := start + limit
	if end > len(authorized) {
		end = len(authorized)
	}

	items := make([]QueueItemDTO, 0, end-start)
	for i := start; i < end; i++ {
		items = append(items, toQueueItemDTO(&authorized[i]))
	}

	return &QueuePageDTO{
		Items:  items,
		Total:  total,
		Limit:  limit,
		Offset: offset,
	}, nil
}

func toQueueItemDTO(row *queueRow) QueueItemDTO {
	var dirID *string
	if row.DirectiveID != nil {
		s := row.DirectiveID.String()
		dirID = &s
	}
	item := QueueItemDTO{
		NodeID:            row.NodeID.String(),
		GraphID:           row.GraphID.String(),
		ContextSpaceID:    row.ContextSpaceID.String(),
		DirectiveID:       dirID,
		DirectiveName:     row.DirectiveName,
		IsMasterNode:      row.IsMasterNode,
		NodeType:          row.NodeType,
		Name:              row.Name,
		Slug:              row.Slug,
		Summary:           row.Summary,
		NodeVersion:       row.NodeVersion,
		VerifiedVersion:   row.VerifiedVersion,
		ContentHash:       row.ContentHash,
		VerificationState: row.VerificationState,
		PendingSince:      row.PendingSince,
	}
	if row.LatestVerID != nil {
		item.LatestVerification = &DTO{
			ID:             row.LatestVerID.String(),
			ContextSpaceID: row.ContextSpaceID.String(),
			NodeID:         row.NodeID.String(),
			NodeVersion:    derefInt64(row.LatestVerNodeVersion),
			ContentHash:    derefString(row.LatestVerContentHash),
			FromState:      derefString(row.LatestVerFromState),
			ToState:        derefString(row.LatestVerToState),
			Action:         derefString(row.LatestVerAction),
			Reason:         derefString(row.LatestVerReason),
			ActorID:        derefUUIDString(row.LatestVerActorID),
			ActorType:      secid.ActorType(derefString(row.LatestVerActorType)),
			CreatedAt:      derefTime(row.LatestVerCreatedAt),
		}
	}
	if row.LatestProvID != nil {
		var srcNodeID *string
		if row.LatestProvSourceNodeID != nil {
			s := row.LatestProvSourceNodeID.String()
			srcNodeID = &s
		}
		item.LatestProvenance = &QueueProvenanceDTO{
			ID:                row.LatestProvID.String(),
			OriginType:        derefString(row.LatestProvOriginType),
			SourceNodeID:      srcNodeID,
			SourceNodeVersion: row.LatestProvSourceNodeVer,
			SourceURI:         derefString(row.LatestProvSourceURI),
			SourceRef:         derefString(row.LatestProvSourceRef),
			SourceHash:        derefString(row.LatestProvSourceHash),
			Note:              derefString(row.LatestProvNote),
			ActorID:           derefUUIDString(row.LatestProvActorID),
			ActorType:         secid.ActorType(derefString(row.LatestProvActorType)),
			CreatedAt:         derefTime(row.LatestProvCreatedAt),
		}
	}
	return item
}

func derefString(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func derefInt64(p *int64) int64 {
	if p == nil {
		return 0
	}
	return *p
}

func derefUUIDString(p *uuid.UUID) string {
	if p == nil {
		return ""
	}
	return p.String()
}

func derefTime(p *time.Time) time.Time {
	if p == nil {
		return time.Time{}
	}
	return *p
}
