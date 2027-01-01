package contextpacks

import (
	"fmt"
	"sort"
	"strings"

	"github.com/google/uuid"
)

type hierarchySeed struct {
	node     SnapshotNodeInput
	viaParID *uuid.UUID
	depth    int
}

type derivedSelection struct {
	startingIDs       []uuid.UUID
	rootReasons       map[uuid.UUID]string
	hierarchyChildren []hierarchySeed
}

// deriveSelectionRoots normalizes Recipe selection scopes into starting roots
// and subordinate hierarchy nodes for the single Resolve engine.
//
// Empty SelectionScope defaults to ScopeSelectedNodes for exact backward
// compatibility with existing persisted Context Pack recipes.
func deriveSelectionRoots(
	recipe Recipe,
	nodeMap map[uuid.UUID]SnapshotNodeInput,
	dirMap map[uuid.UUID]SnapshotDirInput,
	canAccess func(uuid.UUID) bool,
) (derivedSelection, error) {
	scope := recipe.SelectionScope
	if scope == "" {
		scope = ScopeSelectedNodes
	}

	switch scope {
	case ScopeSelectedNodes:
		startingIDs := make([]uuid.UUID, 0, len(recipe.SelectedNodeIDs))
		rootReasons := make(map[uuid.UUID]string, len(recipe.SelectedNodeIDs))
		seen := make(map[uuid.UUID]bool, len(recipe.SelectedNodeIDs))
		for _, raw := range recipe.SelectedNodeIDs {
			id, err := uuid.Parse(strings.TrimSpace(raw))
			if err != nil {
				return derivedSelection{}, fmt.Errorf("%w: invalid uuid %q", ErrStartingNodeNotFound, raw)
			}
			if seen[id] {
				continue
			}
			seen[id] = true
			n, ok := nodeMap[id]
			if !ok || !canAccess(id) {
				return derivedSelection{}, fmt.Errorf("%w: %s", ErrStartingNodeNotFound, id)
			}
			if n.Status == "archived" {
				return derivedSelection{}, fmt.Errorf("%w: %s (%s)", ErrArchivedNodeSelected, n.Name, id)
			}
			startingIDs = append(startingIDs, id)
			rootReasons[id] = "selected"
		}
		if len(startingIDs) == 0 {
			return derivedSelection{}, ErrEmptySnapshot
		}
		return derivedSelection{
			startingIDs: startingIDs,
			rootReasons: rootReasons,
		}, nil

	case ScopeDirectives:
		if len(recipe.DirectiveIDs) == 0 {
			return derivedSelection{}, ErrEmptySnapshot
		}
		selectedDirs := make([]SnapshotDirInput, 0, len(recipe.DirectiveIDs))
		seenDir := make(map[uuid.UUID]bool, len(recipe.DirectiveIDs))
		for _, raw := range recipe.DirectiveIDs {
			did, err := uuid.Parse(strings.TrimSpace(raw))
			if err != nil {
				return derivedSelection{}, fmt.Errorf("%w: invalid uuid %q", ErrDirectiveNotFound, raw)
			}
			if seenDir[did] {
				continue
			}
			seenDir[did] = true
			d, ok := dirMap[did]
			if !ok {
				return derivedSelection{}, fmt.Errorf("%w: %s", ErrDirectiveNotFound, did)
			}
			if d.Status == "archived" {
				return derivedSelection{}, fmt.Errorf("%w: %s (%s)", ErrArchivedDirectiveSelected, d.Name, did)
			}
			selectedDirs = append(selectedDirs, d)
		}
		sort.Slice(selectedDirs, func(i, j int) bool {
			return selectedDirs[i].ID.String() < selectedDirs[j].ID.String()
		})
		return expandDirectiveRoots(selectedDirs, nodeMap, canAccess)

	case ScopeFullSpace:
		activeDirs := make([]SnapshotDirInput, 0, len(dirMap))
		for _, d := range dirMap {
			if d.Status == "archived" {
				continue
			}
			activeDirs = append(activeDirs, d)
		}
		sort.Slice(activeDirs, func(i, j int) bool {
			return activeDirs[i].ID.String() < activeDirs[j].ID.String()
		})
		return expandDirectiveRoots(activeDirs, nodeMap, canAccess)

	default:
		return derivedSelection{}, fmt.Errorf("%w: %q", ErrInvalidSelectionScope, scope)
	}
}

// expandDirectiveRoots sets each active Directive's MasterNodeID as a depth-0
// "directive_master" root and attaches its active, accessible subordinate nodes
// as "hierarchy_child" entries at tree depth >= 1 (cycle-safe).
func expandDirectiveRoots(
	dirs []SnapshotDirInput,
	nodeMap map[uuid.UUID]SnapshotNodeInput,
	canAccess func(uuid.UUID) bool,
) (derivedSelection, error) {
	startingIDs := make([]uuid.UUID, 0, len(dirs))
	rootReasons := make(map[uuid.UUID]string, len(dirs))
	rootSet := make(map[uuid.UUID]bool, len(dirs))
	selectedDirSet := make(map[uuid.UUID]bool, len(dirs))

	for _, d := range dirs {
		selectedDirSet[d.ID] = true
		master, ok := nodeMap[d.MasterNodeID]
		if !ok || !canAccess(master.ID) || master.Status == "archived" {
			continue
		}
		if !rootSet[master.ID] {
			rootSet[master.ID] = true
			startingIDs = append(startingIDs, master.ID)
			rootReasons[master.ID] = "directive_master"
		}
	}

	// Collect all active, accessible non-master nodes inside the selected Directives.
	dirNodes := make([]SnapshotNodeInput, 0)
	for _, n := range nodeMap {
		if !selectedDirSet[n.DirectiveID] || rootSet[n.ID] {
			continue
		}
		if !canAccess(n.ID) || n.Status == "archived" {
			continue
		}
		dirNodes = append(dirNodes, n)
	}
	sort.Slice(dirNodes, func(i, j int) bool {
		if dirNodes[i].DirectiveID != dirNodes[j].DirectiveID {
			return dirNodes[i].DirectiveID.String() < dirNodes[j].DirectiveID.String()
		}
		return dirNodes[i].ID.String() < dirNodes[j].ID.String()
	})

	// Compute deterministic tree depth >= 1 for each hierarchy child (cycle-safe).
	computeDepth := func(n SnapshotNodeInput) int {
		depth := 1
		visited := map[uuid.UUID]bool{n.ID: true}
		cur := n
		for cur.ParentID != nil {
			pid := *cur.ParentID
			if visited[pid] {
				break
			}
			visited[pid] = true
			if rootSet[pid] {
				return depth
			}
			par, ok := nodeMap[pid]
			if !ok || par.DirectiveID != n.DirectiveID || !canAccess(pid) || par.Status == "archived" {
				break
			}
			depth++
			cur = par
		}
		return depth
	}

	children := make([]hierarchySeed, 0, len(dirNodes))
	for _, n := range dirNodes {
		var viaPar *uuid.UUID
		if n.ParentID != nil {
			if par, ok := nodeMap[*n.ParentID]; ok && par.DirectiveID == n.DirectiveID && canAccess(par.ID) && par.Status != "archived" {
				pid := *n.ParentID
				viaPar = &pid
			}
		}
		children = append(children, hierarchySeed{
			node:     n,
			viaParID: viaPar,
			depth:    computeDepth(n),
		})
	}

	if len(startingIDs) == 0 && len(children) == 0 {
		return derivedSelection{}, ErrEmptySnapshot
	}

	return derivedSelection{
		startingIDs:       startingIDs,
		rootReasons:       rootReasons,
		hierarchyChildren: children,
	}, nil
}
