package nodes

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the nodes submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextNodeRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextNodeService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextNodeController, Type: reflect.TypeOf((*Controller)(nil))},
		shared.BeanDef{ID: shared.BeanContextNodeRouter, Type: reflect.TypeOf((*Router)(nil))},
	)
}
