package shared

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/go-playground/validator/v10"
)

type Validator struct {
	validate *validator.Validate
}

type FieldError struct {
	Field   string `json:"field"`
	Rule    string `json:"rule"`
	Message string `json:"message"`
}

func NewValidator() *Validator {
	v := validator.New(validator.WithRequiredStructEnabled())
	_ = v.RegisterValidation("httpurl", func(fl validator.FieldLevel) bool {
		raw := strings.TrimSpace(fl.Field().String())
		if raw == "" {
			return true
		}
		parsed, err := url.ParseRequestURI(raw)
		if err != nil {
			return false
		}
		scheme := strings.ToLower(parsed.Scheme)
		return (scheme == "http" || scheme == "https") && parsed.Host != ""
	})
	_ = v.RegisterValidation("username", func(fl validator.FieldLevel) bool {
		raw := strings.TrimSpace(fl.Field().String())
		if raw == "" {
			return true
		}
		if len(raw) < 3 || len(raw) > 40 {
			return false
		}
		for _, r := range raw {
			if !((r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9')) {
				return false
			}
		}
		return true
	})
	return &Validator{
		validate: v,
	}
}

func (v *Validator) Struct(value any) error {
	err := v.validate.Struct(value)
	if err == nil {
		return nil
	}

	validationErrs, ok := err.(validator.ValidationErrors)
	if !ok {
		return NewValidationError("Invalid request payload", nil)
	}

	details := make([]FieldError, 0, len(validationErrs))
	for _, fieldErr := range validationErrs {
		details = append(details, FieldError{
			Field:   strings.ToLower(fieldErr.Field()),
			Rule:    fieldErr.Tag(),
			Message: formatFieldError(fieldErr),
		})
	}

	return NewValidationError("Validation failed", details)
}

func formatFieldError(fe validator.FieldError) string {
	field := strings.ToLower(fe.Field())
	switch fe.Tag() {
	case "required":
		return fmt.Sprintf("%s is required", field)
	case "email":
		return fmt.Sprintf("%s must be a valid email address", field)
	case "min":
		return fmt.Sprintf("%s must be at least %s characters", field, fe.Param())
	case "max":
		return fmt.Sprintf("%s must be at most %s characters", field, fe.Param())
	case "gte":
		return fmt.Sprintf("%s must be greater than or equal to %s", field, fe.Param())
	case "lte":
		return fmt.Sprintf("%s must be less than or equal to %s", field, fe.Param())
	case "httpurl":
		return fmt.Sprintf("%s must be a valid http or https URL", field)
	case "username":
		return fmt.Sprintf("%s must be 3-40 alphanumeric characters", field)
	default:
		return fmt.Sprintf("%s failed validation rule %s", field, fe.Tag())
	}
}
