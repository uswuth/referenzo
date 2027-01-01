package receipts

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

// RegisterBeans registers beans owned by the receipts submodule.
func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanContextReceiptWriter, Type: reflect.TypeOf((*Writer)(nil))},
	)
}
