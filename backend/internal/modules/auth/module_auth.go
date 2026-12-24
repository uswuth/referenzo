package auth

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanAuthService, Type: reflect.TypeOf((*AuthService)(nil))},
		shared.BeanDef{ID: shared.BeanAuthController, Type: reflect.TypeOf((*AuthController)(nil))},
		shared.BeanDef{ID: shared.BeanAuthDevSeeder, Type: reflect.TypeOf((*DevAccountSeeder)(nil))},
	)
}
