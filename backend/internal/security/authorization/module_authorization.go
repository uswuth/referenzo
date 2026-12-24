package authorization

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers the single global authorization service instance in DI.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{
			ID:   shared.BeanAuthorizationService,
			Type: reflect.TypeOf((*Service)(nil)),
		},
	)
}
