package discovery

import (
	"context"
	"database/sql"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

const CapDiscoveryRead secauthz.Capability = retrieval.CapContextRetrieve

// Loader constructs an already-authorized, immutable DiscoveryInput inside a
// single REPEATABLE READ READ ONLY PostgreSQL transaction.
type Loader struct {
	DB    *gorm.DB
	Authz secauthz.ServiceInterface
}

// DiscoverInWorkspace loads the authorized universe in one REPEATABLE READ READ
// ONLY transaction and invokes discoverer strictly in-memory with zero DB access.
func (l *Loader) DiscoverInWorkspace(
	ctx context.Context,
	workspaceID uuid.UUID,
	actor secid.Actor,
	query DiscoveryQuery,
	discoverer Discoverer,
) (DiscoveryResult, error) {
	if err := ctx.Err(); err != nil {
		return DiscoveryResult{}, err
	}
	if discoverer == nil {
		return DiscoveryResult{}, shared.NewValidationError("discoverer is required", nil)
	}
	input, err := l.LoadAuthorizedUniverse(ctx, workspaceID, actor, query)
	if err != nil {
		return DiscoveryResult{}, err
	}
	return discoverer.Discover(ctx, input)
}

// LoadAuthorizedUniverse opens one REPEATABLE READ READ ONLY transaction,
// evaluates current context_access_grants for the explicit Workspace, and
// returns ONLY authorized active Spaces, Directives, nodes, and relationships.
//
// Invariant: Unauthorized entities are excluded BEFORE returning DiscoveryInput
// so they can never affect discovery ranking or scores.
func (l *Loader) LoadAuthorizedUniverse(
	ctx context.Context,
	workspaceID uuid.UUID,
	actor secid.Actor,
	query DiscoveryQuery,
) (DiscoveryInput, error) {
	if err := ctx.Err(); err != nil {
		return DiscoveryInput{}, err
	}
	if l.Authz == nil {
		return DiscoveryInput{}, errors.New("authorization service is required")
	}
	scope := secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: query.SpaceID}
	if err := l.Authz.Authorize(actor, scope, CapDiscoveryRead); err != nil {
		return DiscoveryInput{}, err
	}

	sqlDB, err := l.DB.DB()
	if err != nil {
		return DiscoveryInput{}, err
	}
	tx, err := sqlDB.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return DiscoveryInput{}, err
	}
	defer func() { _ = tx.Rollback() }()

	return l.LoadAuthorizedUniverseTx(ctx, tx, workspaceID, actor, query)
}

// LoadAuthorizedUniverseTx loads the already-authorized DiscoveryInput using
// the caller's active REPEATABLE READ READ ONLY transaction so downstream
// assembly, prioritization, and projection share one MVCC snapshot.
func (l *Loader) LoadAuthorizedUniverseTx(
	ctx context.Context,
	tx *sql.Tx,
	workspaceID uuid.UUID,
	actor secid.Actor,
	query DiscoveryQuery,
) (DiscoveryInput, error) {
	if err := ctx.Err(); err != nil {
		return DiscoveryInput{}, err
	}

	// 1. Load active Context Spaces strictly inside the explicit Workspace.
	spaceQuery := `
		SELECT cs.id, cs.workspace_id, cg.id, cg.graph_version, cs.space_version,
		       cs.name, cs.slug, cs.description
		  FROM context_spaces cs
		  JOIN context_graphs cg ON cg.context_space_id = cs.id AND cg.workspace_id = cs.workspace_id
		 WHERE cs.workspace_id = $1 AND cs.status = 'active'
	`
	args := []any{workspaceID}
	if query.SpaceID != nil {
		spaceQuery += " AND cs.id = $2"
		args = append(args, *query.SpaceID)
	}
	spaceQuery += " ORDER BY cs.id ASC"

	sRows, err := tx.QueryContext(ctx, spaceQuery, args...)
	if err != nil {
		return DiscoveryInput{}, err
	}
	defer sRows.Close()

	rawSpaces := make([]UniverseSpace, 0)
	for sRows.Next() {
		var sp UniverseSpace
		if err := sRows.Scan(
			&sp.ID, &sp.WorkspaceID, &sp.GraphID, &sp.GraphVersion, &sp.SpaceVersion,
			&sp.Name, &sp.Slug, &sp.Description,
		); err != nil {
			return DiscoveryInput{}, err
		}
		rawSpaces = append(rawSpaces, sp)
	}
	if err := sRows.Err(); err != nil {
		return DiscoveryInput{}, err
	}

	baseAllow := actor.Type == secid.ActorAdmin || actor.HasCapability(string(CapDiscoveryRead))
	authorizedSpaces := make([]UniverseSpace, 0, len(rawSpaces))

	for _, sp := range rawSpaces {
		if err := ctx.Err(); err != nil {
			return DiscoveryInput{}, err
		}

		// Evaluate current grants for this Space on the exact same *sql.Tx.
		var grants []access.ContextAccessGrant
		if actor.Type != secid.ActorAdmin {
			gRows, gErr := tx.QueryContext(ctx, `
				SELECT space_id, directive_id, node_id, effect
				  FROM context_access_grants
				 WHERE workspace_id = $1 AND context_space_id = $2
				   AND principal_type = $3 AND principal_id = $4 AND capability = $5
			`, workspaceID, sp.ID, string(actor.Type), actor.ID, string(CapDiscoveryRead))
			if gErr != nil {
				return DiscoveryInput{}, gErr
			}
			for gRows.Next() {
				var g access.ContextAccessGrant
				if err := gRows.Scan(&g.SpaceID, &g.DirectiveID, &g.NodeID, &g.Effect); err != nil {
					_ = gRows.Close()
					return DiscoveryInput{}, err
				}
				grants = append(grants, g)
			}
			if err := gRows.Err(); err != nil {
				_ = gRows.Close()
				return DiscoveryInput{}, err
			}
			_ = gRows.Close()
		}

		// Skip Space entirely if Space-level grant denies access.
		if actor.Type != secid.ActorAdmin && !access.ResolveEffect(baseAllow, grants, sp.ID, nil, uuid.Nil) {
			continue
		}

		// 2. Load authorized active nodes first so Directives/relationships are checked cleanly.
		nRows, nErr := tx.QueryContext(ctx, `
			SELECT id, context_space_id, graph_id, directive_id, name, summary,
			       description, node_type, is_master_node
			  FROM context_nodes
			 WHERE context_space_id = $1 AND graph_id = $2 AND status = 'active'
			 ORDER BY id ASC
		`, sp.ID, sp.GraphID)
		if nErr != nil {
			return DiscoveryInput{}, nErr
		}
		allowedNodeSet := make(map[uuid.UUID]bool)
		allowedDirViaNode := make(map[uuid.UUID]bool)
		nodes := make([]UniverseNode, 0)
		for nRows.Next() {
			var n UniverseNode
			if err := nRows.Scan(
				&n.ID, &n.ContextSpaceID, &n.GraphID, &n.DirectiveID,
				&n.Name, &n.Summary, &n.Description, &n.NodeType, &n.IsMasterNode,
			); err != nil {
				_ = nRows.Close()
				return DiscoveryInput{}, err
			}
			dID := n.DirectiveID
			if actor.Type == secid.ActorAdmin || access.ResolveEffect(baseAllow, grants, sp.ID, &dID, n.ID) {
				allowedNodeSet[n.ID] = true
				allowedDirViaNode[n.DirectiveID] = true
				nodes = append(nodes, n)
			}
		}
		if err := nRows.Err(); err != nil {
			_ = nRows.Close()
			return DiscoveryInput{}, err
		}
		_ = nRows.Close()

		// 3. Load active Directives where the Directive itself (or at least one node in it) is authorized.
		dRows, dErr := tx.QueryContext(ctx, `
			SELECT id, context_space_id, graph_id, master_node_id, name, slug, description
			  FROM context_directives
			 WHERE context_space_id = $1 AND graph_id = $2 AND status = 'active'
			 ORDER BY id ASC
		`, sp.ID, sp.GraphID)
		if dErr != nil {
			return DiscoveryInput{}, dErr
		}
		directives := make([]UniverseDirective, 0)
		for dRows.Next() {
			var d UniverseDirective
			if err := dRows.Scan(
				&d.ID, &d.ContextSpaceID, &d.GraphID, &d.MasterNodeID,
				&d.Name, &d.Slug, &d.Description,
			); err != nil {
				_ = dRows.Close()
				return DiscoveryInput{}, err
			}
			dID := d.ID
			dirAllowed := actor.Type == secid.ActorAdmin ||
				allowedDirViaNode[d.ID] ||
				access.ResolveEffect(baseAllow, grants, sp.ID, &dID, uuid.Nil)
			if dirAllowed {
				directives = append(directives, d)
			}
		}
		if err := dRows.Err(); err != nil {
			_ = dRows.Close()
			return DiscoveryInput{}, err
		}
		_ = dRows.Close()

		// 4. Load strictly intra-Space relationships where BOTH endpoints are authorized.
		rRows, rErr := tx.QueryContext(ctx, `
			SELECT id, context_space_id, graph_id, source_node_id, target_node_id, relationship_type
			  FROM context_relationships
			 WHERE context_space_id = $1 AND graph_id = $2
			 ORDER BY id ASC
		`, sp.ID, sp.GraphID)
		if rErr != nil {
			return DiscoveryInput{}, rErr
		}
		rels := make([]UniverseRelationship, 0)
		for rRows.Next() {
			var r UniverseRelationship
			if err := rRows.Scan(
				&r.ID, &r.ContextSpaceID, &r.GraphID,
				&r.SourceNodeID, &r.TargetNodeID, &r.RelationshipType,
			); err != nil {
				_ = rRows.Close()
				return DiscoveryInput{}, err
			}
			if allowedNodeSet[r.SourceNodeID] && allowedNodeSet[r.TargetNodeID] {
				rels = append(rels, r)
			}
		}
		if err := rRows.Err(); err != nil {
			_ = rRows.Close()
			return DiscoveryInput{}, err
		}
		_ = rRows.Close()

		if len(nodes) == 0 && len(directives) == 0 {
			continue
		}
		sp.Directives = directives
		sp.Nodes = nodes
		sp.Relationships = rels
		authorizedSpaces = append(authorizedSpaces, sp)
	}

	return DiscoveryInput{
		WorkspaceID: workspaceID,
		Query:       query,
		Spaces:      authorizedSpaces,
	}, nil
}
