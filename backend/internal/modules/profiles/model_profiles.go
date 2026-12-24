package profiles

import (
	"time"

	"github.com/google/uuid"
)

type UserProfile struct {
	UserID       uuid.UUID  `gorm:"type:text;primaryKey"`
	FullName     string     `gorm:"type:text;not null"`
	DisplayName  string     `gorm:"type:text;not null"`
	Username     *string    `gorm:"type:text;uniqueIndex"`
	PhoneNumber  string     `gorm:"type:text;not null;default:''"`
	PhoneVerif   bool       `gorm:"not null;default:false"`
	ProfileImage string     `gorm:"type:text;not null;default:''"`
	DateOfBirth  *time.Time `gorm:""`
	CreatedAt    time.Time  `gorm:"not null"`
	UpdatedAt    time.Time  `gorm:"not null"`
}

func (UserProfile) TableName() string { return "user_profiles" }

type UserAddress struct {
	ID         uuid.UUID `gorm:"type:text;primaryKey"`
	UserID     uuid.UUID `gorm:"type:text;not null;uniqueIndex"`
	CountryID  string    `gorm:"type:text;not null;default:''"`
	StateID    string    `gorm:"type:text;not null;default:''"`
	CityID     string    `gorm:"type:text;not null;default:''"`
	PostalCode string    `gorm:"type:text;not null;default:''"`
	StreetLine string    `gorm:"type:text;not null;default:''"`
	CreatedAt  time.Time `gorm:"not null"`
	UpdatedAt  time.Time `gorm:"not null"`
}

func (UserAddress) TableName() string { return "user_addresses" }

type UpdateProfileRequest struct {
	FullName     *string `json:"full_name" validate:"omitempty,min=2,max=120"`
	DisplayName  *string `json:"display_name" validate:"omitempty,min=2,max=80"`
	Username     *string `json:"username" validate:"omitempty,username"`
	PhoneNumber  *string `json:"phone_number" validate:"omitempty,max=32"`
	ProfileImage *string `json:"profile_image" validate:"omitempty,httpurl,max=512"`
}

type UpdateAddressRequest struct {
	CountryID  *string `json:"country_id" validate:"omitempty,max=64"`
	StateID    *string `json:"state_id" validate:"omitempty,max=64"`
	CityID     *string `json:"city_id" validate:"omitempty,max=64"`
	PostalCode *string `json:"postal_code" validate:"omitempty,max=32"`
	StreetLine *string `json:"street_line" validate:"omitempty,max=255"`
}

type AddressDTO struct {
	CountryID   string `json:"country_id"`
	CountryName string `json:"country_name,omitempty"`
	StateID     string `json:"state_id"`
	CityID      string `json:"city_id"`
	PostalCode  string `json:"postal_code"`
	StreetLine  string `json:"street_line"`
}

// PersonalAccountDTO is strictly for the authenticated owner's private account endpoint.
type PersonalAccountDTO struct {
	UserID        string      `json:"user_id"`
	Email         string      `json:"email"`
	EmailVerified bool        `json:"email_verified"`
	FullName      string      `json:"full_name"`
	DisplayName   string      `json:"display_name"`
	Username      *string     `json:"username,omitempty"`
	PhoneNumber   string      `json:"phone_number,omitempty"`
	PhoneVerified bool        `json:"phone_verified"`
	ProfileImage  string      `json:"profile_image,omitempty"`
	Address       *AddressDTO `json:"address,omitempty"`
	CreatedAt     time.Time   `json:"created_at"`
	UpdatedAt     time.Time   `json:"updated_at"`
}

// PublicProfileDTO exposes only non-sensitive collaboration identity.
type PublicProfileDTO struct {
	UserID       string  `json:"user_id"`
	DisplayName  string  `json:"display_name"`
	Username     *string `json:"username,omitempty"`
	ProfileImage string  `json:"profile_image,omitempty"`
}

// TeamMemberProfileDTO enforces privacy boundaries for workspace member views (never exposes DOB/address/billing).
type TeamMemberProfileDTO struct {
	UserID       string  `json:"user_id"`
	DisplayName  string  `json:"display_name"`
	Username     *string `json:"username,omitempty"`
	ProfileImage string  `json:"profile_image,omitempty"`
	WorkEmail    string  `json:"work_email,omitempty"`
	Role         string  `json:"role"`
	Status       string  `json:"status"`
}
