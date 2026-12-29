package assets

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the assets submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextAssetRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextAssetService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextAssetController, Type: reflect.TypeOf((*Controller)(nil))},
		shared.BeanDef{ID: shared.BeanContextAssetRouter, Type: reflect.TypeOf((*Router)(nil))},
	)
}
