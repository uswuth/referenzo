package pipeline

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers beans owned by the pipeline submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextPipelineService, Type: reflect.TypeOf((*Service)(nil))},
	)
}
