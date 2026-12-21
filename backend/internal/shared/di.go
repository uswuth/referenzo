package shared

import (
	"fmt"
	"reflect"

	"github.com/goioc/di"
)

type BeanDef struct {
	ID   string
	Type reflect.Type
}

func RegisterBeans(defs ...BeanDef) error {
	for _, def := range defs {
		overwritten, err := di.RegisterBean(def.ID, def.Type)
		if err != nil {
			return fmt.Errorf("register bean %q: %w", def.ID, err)
		}
		if overwritten {
			return fmt.Errorf("duplicate bean registration %q", def.ID)
		}
	}
	return nil
}

func RegisterInstance(id string, instance interface{}) error {
	overwritten, err := di.RegisterBeanInstance(id, instance)
	if err != nil {
		return fmt.Errorf("register bean %q: %w", id, err)
	}
	if overwritten {
		return fmt.Errorf("duplicate bean registration %q", id)
	}
	return nil
}

func Resolve[T any](id string) (T, error) {
	var zero T
	instance, err := di.GetInstanceSafe(id)
	if err != nil {
		return zero, fmt.Errorf("resolve bean %q: %w", id, err)
	}
	typed, ok := instance.(T)
	if !ok {
		return zero, fmt.Errorf("bean %q has unexpected type %T", id, instance)
	}
	return typed, nil
}
