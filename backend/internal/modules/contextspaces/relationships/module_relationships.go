package relationships

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the relationships submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextRelationshipRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextRelationshipService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextRelationshipController, Type: reflect.TypeOf((*Controller)(nil))},
		shared.BeanDef{ID: shared.BeanContextRelationshipRouter, Type: reflect.TypeOf((*Router)(nil))},
	)
}
