package contextspaces

import (
	"reflect"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/assets"
	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/mcptools"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/pipeline"
	"referenzo/backend/internal/modules/contextspaces/proposals"
	"referenzo/backend/internal/modules/contextspaces/provenance"
	"referenzo/backend/internal/modules/contextspaces/receipts"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/contextspaces/verification"
	"referenzo/backend/internal/shared"
)

// AllModels returns every GORM model owned by the contextspaces module.
// P0 tables with composite FKs, partial unique indexes, CHECK constraints, and
// triggers are finalized by database.ApplyP0Schema during explicit migration.
func AllModels() []any {
	return []any{
		&spaces.ContextSpace{},
		&spaces.ContextGraph{},
		&nodes.ContextNode{},
	}
}

// RegisterBeans delegates bean registration to each submodule and registers
// the parent Router that composes their routes.
func RegisterBeans() error {
	for _, register := range []func() error{
		spaces.RegisterBeans,
		nodes.RegisterBeans,
		directives.RegisterBeans,
		relationships.RegisterBeans,
		assets.RegisterBeans,
		provenance.RegisterBeans,
		verification.RegisterBeans,
		access.RegisterBeans,
		proposals.RegisterBeans,
		retrieval.RegisterBeans,
		contextpacks.RegisterBeans,
		pipeline.RegisterBeans,
		receipts.RegisterBeans,
		mcptools.RegisterBeans,
	} {
		if err := register(); err != nil {
			return err
		}
	}
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextSpacesRouter, Type: reflect.TypeOf((*Router)(nil))},
	)
}
