package identity

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanIdentityRepository, Type: reflect.TypeOf((*IdentityRepository)(nil))},
		shared.BeanDef{ID: shared.BeanIdentityService, Type: reflect.TypeOf((*IdentityService)(nil))},
	)
}
