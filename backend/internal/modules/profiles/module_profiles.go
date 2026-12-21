package profiles

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanProfileRepository, Type: reflect.TypeOf((*ProfileRepository)(nil))},
		shared.BeanDef{ID: shared.BeanProfileService, Type: reflect.TypeOf((*ProfileService)(nil))},
		shared.BeanDef{ID: shared.BeanProfileController, Type: reflect.TypeOf((*ProfileController)(nil))},
	)
}
