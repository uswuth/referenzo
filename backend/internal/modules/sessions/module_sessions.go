package sessions

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanSessionRepository, Type: reflect.TypeOf((*SessionRepository)(nil))},
		shared.BeanDef{ID: shared.BeanSessionService, Type: reflect.TypeOf((*SessionService)(nil))},
		shared.BeanDef{ID: shared.BeanSessionController, Type: reflect.TypeOf((*SessionController)(nil))},
	)
}
