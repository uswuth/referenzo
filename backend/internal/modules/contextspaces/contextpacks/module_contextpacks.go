package contextpacks

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the contextpacks submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextPackRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextPackService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextPackController, Type: reflect.TypeOf((*Controller)(nil))},
	)
}
