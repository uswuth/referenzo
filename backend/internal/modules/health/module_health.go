package health

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanHealthService, Type: reflect.TypeOf((*HealthService)(nil))},
		shared.BeanDef{ID: shared.BeanHealthController, Type: reflect.TypeOf((*HealthController)(nil))},
	)
}
