package geography

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanGeographyRepository, Type: reflect.TypeOf((*GeographyRepository)(nil))},
		shared.BeanDef{ID: shared.BeanGeographyService, Type: reflect.TypeOf((*GeographyService)(nil))},
		shared.BeanDef{ID: shared.BeanGeographyController, Type: reflect.TypeOf((*GeographyController)(nil))},
		shared.BeanDef{ID: shared.BeanGeographySeeder, Type: reflect.TypeOf((*GeographySeeder)(nil))},
	)
}
