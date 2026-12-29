package retrieval

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the retrieval submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextRetrievalService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextRetrievalController, Type: reflect.TypeOf((*Controller)(nil))},
	)
}
