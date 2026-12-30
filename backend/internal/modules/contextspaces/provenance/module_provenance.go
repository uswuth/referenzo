package provenance

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the provenance submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextProvenanceRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextProvenanceService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextProvenanceController, Type: reflect.TypeOf((*Controller)(nil))},
	)
}
