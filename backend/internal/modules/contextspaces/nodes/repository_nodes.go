package nodes

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"referenzo/backend/internal/modules/contextspaces/spaces"
)

var (
	ErrNotFound                  = errors.New("context node not found")
	ErrHasChildren               = errors.New("context node has child nodes")
	ErrCyclicHierarchy           = errors.New("cannot move node into itself or its descendant")
	ErrMaxDepthExceeded          = errors.New("maximum node hierarchy depth exceeded")
	ErrCrossGraphNode            = errors.New("one or more nodes do not belong to this graph")
	ErrParentArchived            = errors.New("cannot attach or restore an active node under an archived parent")
	ErrParentMissing             = errors.New("cannot restore node because its parent no longer exists")
	ErrInvalidNodeID             = errors.New("invalid node id format")
	ErrNodeArchived              = errors.New("context node is archived")
	ErrMasterNodeLifecycleLocked = errors.New("master node lifecycle is managed by its owning directive")
	ErrCrossDirectiveMove        = errors.New("cannot move node across directive boundaries")
	ErrDirectiveNotFound         = errors.New("context directive not found")
	ErrDirectiveArchived         = errors.New("context directive is archived")
	ErrVersionConflict           = errors.New("node version conflict")
	ErrDuplicateNodeID           = errors.New("duplicate node id in request")
)

type RepositoryInterface interface {
	VerifyGraphOwnership(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID) (*spaces.ContextGraph, error)
	CreateWithParentCheck(ctx context.Context, node *ContextNode, parentID *uuid.UUID, maxDepth int) error
	FindByID(ctx context.Context, graphID, nodeID uuid.UUID) (*ContextNode, error)
	FindBySlug(ctx context.Context, graphID uuid.UUID, slug string) (*ContextNode, error)
	List(ctx context.Context, graphID uuid.UUID, q ListQuery) ([]ContextNode, int64, error)
	FindByIDs(ctx context.Context, graphID uuid.UUID, ids []uuid.UUID) ([]ContextNode, error)
	FindDescendants(ctx context.Context, graphID uuid.UUID, pathPrefix string, includeArchived bool, limit, offset int) ([]ContextNode, int64, error)
	Update(ctx context.Context, graphID, nodeID uuid.UUID, fields map[string]any, bumpVersion bool, now time.Time) (*ContextNode, error)
	MoveSubtree(ctx context.Context, graphID, nodeID uuid.UUID, newParentID *uuid.UUID, newSortOrder *int, maxDepth int, now time.Time) (*ContextNode, error)
	BulkUpdatePositions(ctx context.Context, graphID uuid.UUID, items []PositionItem, now time.Time) (int, int, error)
	ArchiveSubtree(ctx context.Context, graphID, nodeID uuid.UUID, cascade bool, now time.Time) (*ContextNode, error)
	DeleteSubtree(ctx context.Context, graphID, nodeID uuid.UUID, cascade bool) error
	Restore(ctx context.Context, graphID, nodeID uuid.UUID, now time.Time) (*ContextNode, error)
	ListRevisions(ctx context.Context, graphID, nodeID uuid.UUID) ([]RevisionDTO, error)
	GetRevision(ctx context.Context, graphID, nodeID uuid.UUID, version int64) (*RevisionDTO, error)
}

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) VerifyGraphOwnership(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID) (*spaces.ContextGraph, error) {
	var g spaces.ContextGraph
	err := r.DB.WithContext(ctx).
		Where("id = ? AND context_space_id = ? AND workspace_id = ?", graphID.String(), spaceID.String(), workspaceID.String()).
		First(&g).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, spaces.ErrNotFound
		}
		return nil, err
	}
	return &g, nil
}

// lockGraphTx acquires a canonical graph-level row lock first in every mutating
// hierarchy transaction to prevent deadlocks and race conditions across
// CreateWithParentCheck, MoveSubtree, ArchiveSubtree, DeleteSubtree, and Restore.
func lockGraphTx(tx *gorm.DB, graphID uuid.UUID) error {
	var g spaces.ContextGraph
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("id = ?", graphID.String()).
		First(&g).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return spaces.ErrNotFound
		}
		return err
	}
	return nil
}

// CreateWithParentCheck locks the owning ContextGraph row, validates parent
// existence, active status, and max depth inside the transaction, computes the
// materialized path and depth atomically, inserts the node, and bumps graph_version.
func (r *Repository) CreateWithParentCheck(ctx context.Context, node *ContextNode, parentID *uuid.UUID, maxDepth int) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := lockGraphTx(tx, node.GraphID); err != nil {
			return err
		}
		if err := CheckSpaceActiveTx(tx, node.ContextSpaceID); err != nil {
			return err
		}

		depth := 0
		path := "/" + node.ID.String()
		if parentID != nil {
			var parent ContextNode
			if err := tx.Where("id = ? AND graph_id = ?", parentID.String(), node.GraphID.String()).First(&parent).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return ErrNotFound
				}
				return err
			}
			if parent.Status == spaces.StatusArchived {
				return ErrParentArchived
			}
			if err := CheckDirectiveActiveTx(tx, parent.DirectiveID); err != nil {
				return err
			}
			depth = parent.Depth + 1
			if depth > maxDepth {
				return ErrMaxDepthExceeded
			}
			path = parent.Path + "/" + node.ID.String()
			// Inherit owning directive from parent to preserve subtree invariants.
			node.DirectiveID = parent.DirectiveID
		} else if node.DirectiveID != nil {
			if err := CheckDirectiveActiveTx(tx, node.DirectiveID); err != nil {
				return err
			}
		}

		node.ParentID = parentID
		node.Depth = depth
		node.Path = path

		if err := tx.Create(node).Error; err != nil {
			return err
		}
		if err := spaces.BumpGraphVersionTx(tx, node.GraphID, node.CreatedAt); err != nil {
			return err
		}
		if err := RecordRevisionTx(tx, node, ChangeLifecycle, "Initial node creation", node.CreatedBy, node.CreatedByType, node.CreatedAt); err != nil {
			return err
		}
		return RecordInitialProvenanceTx(tx, node, "", "Node created", node.CreatedBy, node.CreatedByType, node.CreatedAt)
	})
}

func (r *Repository) FindByID(ctx context.Context, graphID, nodeID uuid.UUID) (*ContextNode, error) {
	var n ContextNode
	err := r.DB.WithContext(ctx).
		Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).
		First(&n).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &n, nil
}

func (r *Repository) FindBySlug(ctx context.Context, graphID uuid.UUID, slug string) (*ContextNode, error) {
	var n ContextNode
	err := r.DB.WithContext(ctx).
		Where("graph_id = ? AND slug = ?", graphID.String(), slug).
		First(&n).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &n, nil
}

func (r *Repository) List(ctx context.Context, graphID uuid.UUID, q ListQuery) ([]ContextNode, int64, error) {
	query := r.DB.WithContext(ctx).Model(&ContextNode{}).Where("graph_id = ?", graphID.String())
	if !q.IncludeArchived {
		query = query.Where("status = ?", spaces.StatusActive)
	}
	if q.RootsOnly {
		query = query.Where("parent_id IS NULL")
	} else if q.ParentID != nil {
		query = query.Where("parent_id = ?", q.ParentID.String())
	}
	if q.NodeType != nil {
		query = query.Where("node_type = ?", *q.NodeType)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	items := make([]ContextNode, 0)
	err := query.
		Order("depth ASC, sort_order ASC, created_at ASC").
		Limit(q.Limit).
		Offset(q.Offset).
		Find(&items).Error
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *Repository) FindByIDs(ctx context.Context, graphID uuid.UUID, ids []uuid.UUID) ([]ContextNode, error) {
	if len(ids) == 0 {
		return []ContextNode{}, nil
	}
	rawIDs := make([]string, 0, len(ids))
	for _, id := range ids {
		rawIDs = append(rawIDs, id.String())
	}
	items := make([]ContextNode, 0, len(ids))
	err := r.DB.WithContext(ctx).
		Where("graph_id = ? AND id IN ?", graphID.String(), rawIDs).
		Find(&items).Error
	return items, err
}

func (r *Repository) FindDescendants(ctx context.Context, graphID uuid.UUID, pathPrefix string, includeArchived bool, limit, offset int) ([]ContextNode, int64, error) {
	query := r.DB.WithContext(ctx).Model(&ContextNode{}).
		Where("graph_id = ? AND path LIKE ?", graphID.String(), pathPrefix+"/%")
	if !includeArchived {
		query = query.Where("status = ?", spaces.StatusActive)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	items := make([]ContextNode, 0)
	err := query.
		Order("depth ASC, sort_order ASC, created_at ASC").
		Limit(limit).
		Offset(offset).
		Find(&items).Error
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// Update applies only explicitly provided metadata columns inside a transaction.
// Protected hierarchy and lifecycle columns (parent_id, path, depth, status, archived_at)
// are never overwritten by metadata updates.
func (r *Repository) Update(ctx context.Context, graphID, nodeID uuid.UUID, fields map[string]any, bumpVersion bool, now time.Time) (*ContextNode, error) {
	var updated ContextNode
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if bumpVersion {
			if err := lockGraphTx(tx, graphID); err != nil {
				return err
			}
		}

		var current ContextNode
		if err := tx.Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).First(&current).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := CheckSpaceActiveTx(tx, current.ContextSpaceID); err != nil {
			return err
		}
		if err := CheckDirectiveActiveTx(tx, current.DirectiveID); err != nil {
			return err
		}
		if current.Status == spaces.StatusArchived {
			return ErrNodeArchived
		}
		if expRaw, ok := fields["expected_node_version"]; ok {
			if expVer, ok := expRaw.(int64); ok && expVer > 0 && current.NodeVersion != expVer {
				return ErrVersionConflict
			}
		}

		safeFields := make(map[string]any, len(fields)+1)
		for k, v := range fields {
			switch k {
			case "parent_id", "path", "depth", "status", "archived_at", "directive_id", "is_master_node", "expected_node_version":
				continue
			default:
				safeFields[k] = v
			}
		}

		if len(safeFields) > 0 {
			safeFields["updated_at"] = now
			if bumpVersion {
				safeFields["node_version"] = gorm.Expr("node_version + 1")
			}
			res := tx.Model(&ContextNode{}).
				Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).
				Updates(safeFields)
			if res.Error != nil {
				return res.Error
			}
			if res.RowsAffected == 0 {
				return ErrNotFound
			}
			if bumpVersion {
				if err := spaces.BumpGraphVersionTx(tx, graphID, now); err != nil {
					return err
				}
			}
		}

		if err := tx.Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).First(&updated).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if bumpVersion {
			if updated.ContentHash != current.ContentHash ||
				updated.Name != current.Name ||
				updated.Summary != current.Summary ||
				updated.NodeType != current.NodeType ||
				updated.InheritancePolicy != current.InheritancePolicy {
				if err := RecordRevisionTx(tx, &updated, ChangeSemantic, "Node updated", current.CreatedBy, current.CreatedByType, now); err != nil {
					return err
				}
				if err := AutoInvalidateVerificationTx(tx, &updated, "semantic node change", current.CreatedBy, current.CreatedByType, now); err != nil {
					return err
				}
			} else {
				if err := RecordRevisionTx(tx, &updated, ChangeStructural, "Node metadata updated", current.CreatedBy, current.CreatedByType, now); err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (r *Repository) MoveSubtree(
	ctx context.Context,
	graphID, nodeID uuid.UUID,
	newParentID *uuid.UUID,
	newSortOrder *int,
	maxDepth int,
	now time.Time,
) (*ContextNode, error) {
	var moved ContextNode
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := lockGraphTx(tx, graphID); err != nil {
			return err
		}

		if err := tx.Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).First(&moved).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := CheckSpaceActiveTx(tx, moved.ContextSpaceID); err != nil {
			return err
		}
		if err := CheckDirectiveActiveTx(tx, moved.DirectiveID); err != nil {
			return err
		}
		if moved.Status == spaces.StatusArchived {
			return ErrNodeArchived
		}
		if moved.IsMasterNode {
			return ErrMasterNodeLifecycleLocked
		}

		oldPath := moved.Path
		oldDepth := moved.Depth

		var newPath string
		var newDepth int
		if newParentID == nil {
			if moved.DirectiveID != nil {
				return ErrCrossDirectiveMove
			}
			newPath = "/" + moved.ID.String()
			newDepth = 0
		} else {
			if *newParentID == moved.ID {
				return ErrCyclicHierarchy
			}
			var dest ContextNode
			if err := tx.Where("id = ? AND graph_id = ?", newParentID.String(), graphID.String()).First(&dest).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return ErrNotFound
				}
				return err
			}
			if dest.Status == spaces.StatusArchived {
				return ErrParentArchived
			}
			if (moved.DirectiveID == nil) != (dest.DirectiveID == nil) ||
				(moved.DirectiveID != nil && dest.DirectiveID != nil && *moved.DirectiveID != *dest.DirectiveID) {
				return ErrCrossDirectiveMove
			}
			if strings.HasPrefix(dest.Path, oldPath+"/") {
				return ErrCyclicHierarchy
			}
			newPath = dest.Path + "/" + moved.ID.String()
			newDepth = dest.Depth + 1
		}

		depthDelta := newDepth - oldDepth

		var descendants []ContextNode
		if err := tx.Where("graph_id = ? AND path LIKE ?", graphID.String(), oldPath+"/%").
			Order("depth ASC").
			Find(&descendants).Error; err != nil {
			return err
		}

		maxResultDepth := newDepth
		for _, d := range descendants {
			if candidate := d.Depth + depthDelta; candidate > maxResultDepth {
				maxResultDepth = candidate
			}
		}
		if maxResultDepth > maxDepth {
			return ErrMaxDepthExceeded
		}

		sortOrder := moved.SortOrder
		if newSortOrder != nil {
			sortOrder = *newSortOrder
		}

		moved.ParentID = newParentID
		moved.Path = newPath
		moved.Depth = newDepth
		moved.SortOrder = sortOrder
		moved.UpdatedAt = now

		if err := tx.Model(&ContextNode{}).
			Where("id = ? AND graph_id = ?", moved.ID.String(), graphID.String()).
			Updates(map[string]any{
				"parent_id":  newParentID,
				"path":       newPath,
				"depth":      newDepth,
				"sort_order": sortOrder,
				"updated_at": now,
			}).Error; err != nil {
			return err
		}

		// Performance note (AUD-013): updates run one statement per descendant
		// while holding the graph row lock to keep SQL portable across SQLite
		// and PostgreSQL. Optimize into dialect-specific batched SQL only if
		// profiling shows contention on large subtrees.
		for _, d := range descendants {
			updatedPath := newPath + strings.TrimPrefix(d.Path, oldPath)
			updatedDepth := d.Depth + depthDelta
			if err := tx.Model(&ContextNode{}).
				Where("id = ? AND graph_id = ?", d.ID.String(), graphID.String()).
				Updates(map[string]any{
					"path":       updatedPath,
					"depth":      updatedDepth,
					"updated_at": now,
				}).Error; err != nil {
				return err
			}
		}

		return spaces.BumpGraphVersionTx(tx, graphID, now)
	})
	if err != nil {
		return nil, err
	}
	return &moved, nil
}

func floatPtrEqual(a, b *float64) bool {
	if a == nil && b == nil {
		return true
	}
	if a == nil || b == nil {
		return false
	}
	return *a == *b
}

func (r *Repository) BulkUpdatePositions(ctx context.Context, graphID uuid.UUID, items []PositionItem, now time.Time) (int, int, error) {
	byID := make(map[uuid.UUID]PositionItem, len(items))
	orderedIDs := make([]string, 0, len(items))
	for _, item := range items {
		id, err := uuid.Parse(strings.TrimSpace(item.ID))
		if err != nil {
			return 0, 0, ErrInvalidNodeID
		}
		if _, seen := byID[id]; seen {
			return 0, 0, ErrDuplicateNodeID
		}
		orderedIDs = append(orderedIDs, id.String())
		byID[id] = item
	}

	var updated, skipped int
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := lockGraphTx(tx, graphID); err != nil {
			return err
		}
		var spaceIDStr string
		if err := tx.Raw("SELECT context_space_id FROM context_graphs WHERE id = ?", graphID.String()).Scan(&spaceIDStr).Error; err != nil {
			return err
		}
		spaceID, err := uuid.Parse(spaceIDStr)
		if err != nil {
			return spaces.ErrNotFound
		}
		if err := CheckSpaceActiveTx(tx, spaceID); err != nil {
			return err
		}

		var existing []ContextNode
		if err := tx.Where("graph_id = ? AND id IN ?", graphID.String(), orderedIDs).Find(&existing).Error; err != nil {
			return err
		}
		if len(existing) != len(byID) {
			return ErrCrossGraphNode
		}
		for _, n := range existing {
			if n.Status == spaces.StatusArchived {
				return ErrNodeArchived
			}
		}

		for _, n := range existing {
			req := byID[n.ID]
			posUnchanged := n.PositionX == req.PositionX && n.PositionY == req.PositionY
			widthTarget := n.Width
			if req.Width != nil {
				widthTarget = req.Width
			}
			heightTarget := n.Height
			if req.Height != nil {
				heightTarget = req.Height
			}
			sizeUnchanged := floatPtrEqual(n.Width, widthTarget) && floatPtrEqual(n.Height, heightTarget)

			if posUnchanged && sizeUnchanged {
				skipped++
				continue
			}

			updates := map[string]any{
				"position_x": req.PositionX,
				"position_y": req.PositionY,
				"updated_at": now,
			}
			if req.Width != nil {
				updates["width"] = *req.Width
			}
			if req.Height != nil {
				updates["height"] = *req.Height
			}
			if err := tx.Model(&ContextNode{}).
				Where("id = ? AND graph_id = ?", n.ID.String(), graphID.String()).
				Updates(updates).Error; err != nil {
				return err
			}
			updated++
		}
		return nil
	})
	if err != nil {
		return 0, 0, err
	}
	return updated, skipped, nil
}

func (r *Repository) ArchiveSubtree(ctx context.Context, graphID, nodeID uuid.UUID, cascade bool, now time.Time) (*ContextNode, error) {
	var target ContextNode
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := lockGraphTx(tx, graphID); err != nil {
			return err
		}
		if err := tx.Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).First(&target).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := CheckSpaceActiveTx(tx, target.ContextSpaceID); err != nil {
			return err
		}
		if target.IsMasterNode {
			return ErrMasterNodeLifecycleLocked
		}

		var childCount int64
		if err := tx.Model(&ContextNode{}).
			Where("graph_id = ? AND path LIKE ? AND status = ?", graphID.String(), target.Path+"/%", spaces.StatusActive).
			Count(&childCount).Error; err != nil {
			return err
		}
		if childCount > 0 && !cascade {
			return ErrHasChildren
		}

		updates := map[string]any{
			"status":       spaces.StatusArchived,
			"archived_at":  now,
			"node_version": gorm.Expr("node_version + 1"),
			"updated_at":   now,
		}
		if err := tx.Model(&ContextNode{}).
			Where("id = ? AND graph_id = ?", target.ID.String(), graphID.String()).
			Updates(updates).Error; err != nil {
			return err
		}
		if cascade && childCount > 0 {
			if err := tx.Model(&ContextNode{}).
				Where("graph_id = ? AND path LIKE ?", graphID.String(), target.Path+"/%").
				Updates(updates).Error; err != nil {
				return err
			}
		}

		target.Status = spaces.StatusArchived
		target.ArchivedAt = &now
		target.NodeVersion++
		target.UpdatedAt = now
		if err := spaces.BumpGraphVersionTx(tx, graphID, now); err != nil {
			return err
		}
		return RecordRevisionTx(tx, &target, ChangeLifecycle, "Node archived", target.CreatedBy, target.CreatedByType, now)
	})
	if err != nil {
		return nil, err
	}
	return &target, nil
}

func (r *Repository) DeleteSubtree(ctx context.Context, graphID, nodeID uuid.UUID, cascade bool) error {
	now := time.Now().UTC()
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := lockGraphTx(tx, graphID); err != nil {
			return err
		}
		var target ContextNode
		if err := tx.Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).First(&target).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if target.IsMasterNode {
			return ErrMasterNodeLifecycleLocked
		}

		var childCount int64
		if err := tx.Model(&ContextNode{}).
			Where("graph_id = ? AND path LIKE ?", graphID.String(), target.Path+"/%").
			Count(&childCount).Error; err != nil {
			return err
		}
		if childCount > 0 && !cascade {
			return ErrHasChildren
		}

		if cascade && childCount > 0 {
			if err := tx.Where("graph_id = ? AND path LIKE ?", graphID.String(), target.Path+"/%").
				Delete(&ContextNode{}).Error; err != nil {
				return err
			}
		}
		if err := tx.Where("id = ? AND graph_id = ?", target.ID.String(), graphID.String()).
			Delete(&ContextNode{}).Error; err != nil {
			return err
		}
		return spaces.BumpGraphVersionTx(tx, graphID, now)
	})
}

func (r *Repository) Restore(ctx context.Context, graphID, nodeID uuid.UUID, now time.Time) (*ContextNode, error) {
	var target ContextNode
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := lockGraphTx(tx, graphID); err != nil {
			return err
		}
		if err := tx.Where("id = ? AND graph_id = ?", nodeID.String(), graphID.String()).First(&target).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := CheckSpaceActiveTx(tx, target.ContextSpaceID); err != nil {
			return err
		}
		if target.IsMasterNode {
			return ErrMasterNodeLifecycleLocked
		}
		if err := CheckDirectiveActiveTx(tx, target.DirectiveID); err != nil {
			return err
		}
		if target.ParentID != nil {
			var parent ContextNode
			if err := tx.Where("id = ? AND graph_id = ?", target.ParentID.String(), graphID.String()).First(&parent).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return ErrParentMissing
				}
				return err
			}
			if parent.Status == spaces.StatusArchived {
				return ErrParentArchived
			}
		}
		if err := tx.Model(&ContextNode{}).
			Where("id = ? AND graph_id = ?", target.ID.String(), graphID.String()).
			Updates(map[string]any{
				"status":       spaces.StatusActive,
				"archived_at":  nil,
				"node_version": gorm.Expr("node_version + 1"),
				"updated_at":   now,
			}).Error; err != nil {
			return err
		}
		target.Status = spaces.StatusActive
		target.ArchivedAt = nil
		target.NodeVersion++
		target.UpdatedAt = now
		if err := spaces.BumpGraphVersionTx(tx, graphID, now); err != nil {
			return err
		}
		return RecordRevisionTx(tx, &target, ChangeLifecycle, "Node restored", target.CreatedBy, target.CreatedByType, now)
	})
	if err != nil {
		return nil, err
	}
	return &target, nil
}
