package verification

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the verification submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextVerificationRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextVerificationService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextVerificationController, Type: reflect.TypeOf((*Controller)(nil))},
	)
}
