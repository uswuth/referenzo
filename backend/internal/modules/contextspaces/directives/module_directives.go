package directives

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the directives submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextDirectiveRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextDirectiveService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextDirectiveController, Type: reflect.TypeOf((*Controller)(nil))},
		shared.BeanDef{ID: shared.BeanContextDirectiveRouter, Type: reflect.TypeOf((*Router)(nil))},
	)
}
