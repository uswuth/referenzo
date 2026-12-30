package mcptools

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextMcpToolsRegistrar, Type: reflect.TypeOf((*Registrar)(nil))},
	)
}
