package desktopauth

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanDesktopAuthRepository, Type: reflect.TypeOf((*DesktopAuthRepository)(nil))},
		shared.BeanDef{ID: shared.BeanDesktopAuthService, Type: reflect.TypeOf((*DesktopAuthService)(nil))},
		shared.BeanDef{ID: shared.BeanDesktopAuthController, Type: reflect.TypeOf((*DesktopAuthController)(nil))},
	)
}
