package shared

import (
	"fmt"

	"github.com/google/uuid"
)

func ParseUUIDParam(raw, name string) (uuid.UUID, error) {
	id, err := uuid.Parse(raw)
	if err != nil {
		return uuid.Nil, NewBadRequestError(fmt.Sprintf("Invalid %s UUID format", name))
	}
	return id, nil
}
