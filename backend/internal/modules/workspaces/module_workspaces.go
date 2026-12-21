package workspaces

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanWorkspaceRepository, Type: reflect.TypeOf((*WorkspaceRepository)(nil))},
		shared.BeanDef{ID: shared.BeanWorkspaceService, Type: reflect.TypeOf((*WorkspaceService)(nil))},
		shared.BeanDef{ID: shared.BeanWorkspaceController, Type: reflect.TypeOf((*WorkspaceController)(nil))},
	)
}
