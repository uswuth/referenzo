package proposals

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers all beans owned by the proposals submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextProposalRepository, Type: reflect.TypeOf((*Repository)(nil))},
		shared.BeanDef{ID: shared.BeanContextProposalService, Type: reflect.TypeOf((*Service)(nil))},
		shared.BeanDef{ID: shared.BeanContextProposalController, Type: reflect.TypeOf((*Controller)(nil))},
		shared.BeanDef{ID: shared.BeanContextProposalRouter, Type: reflect.TypeOf((*Router)(nil))},
	)
}
