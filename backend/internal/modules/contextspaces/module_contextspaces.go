package contextspaces

import (
	"reflect"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/shared"
)

// AllModels returns every GORM model owned by the contextspaces module.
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
	} {
		if err := register(); err != nil {
			return err
		}
	}
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextSpacesRouter, Type: reflect.TypeOf((*Router)(nil))},
	)
}
