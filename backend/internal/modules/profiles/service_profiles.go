package profiles

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nyaruka/phonenumbers"

	"referenzo/backend/internal/modules/geography"
	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/shared"
)

type ProfileServiceInterface interface {
	CreateInitial(ctx context.Context, userID uuid.UUID, fullName, displayName string) error
	GetPersonal(ctx context.Context, userID uuid.UUID) (*PersonalAccountDTO, error)
	GetPublic(ctx context.Context, userID uuid.UUID) (*PublicProfileDTO, error)
	UpdatePersonal(ctx context.Context, userID uuid.UUID, req UpdateProfileRequest) (*PersonalAccountDTO, error)
	UpdateAddress(ctx context.Context, userID uuid.UUID, req UpdateAddressRequest) (*AddressDTO, error)
}

type ProfileService struct {
	Repository ProfileRepositoryInterface          `di.inject:"profiles.repository"`
	Identity   identity.IdentityServiceInterface   `di.inject:"identity.service"`
	Geography  geography.GeographyServiceInterface `di.inject:"geography.service"`
}

func (s *ProfileService) CreateInitial(ctx context.Context, userID uuid.UUID, fullName, displayName string) error {
	now := time.Now().UTC()
	full := strings.TrimSpace(fullName)
	disp := strings.TrimSpace(displayName)
	if disp == "" {
		disp = full
	}
	return s.Repository.CreateDefault(ctx, &UserProfile{
		UserID:      userID,
		FullName:    full,
		DisplayName: disp,
		CreatedAt:   now,
		UpdatedAt:   now,
	})
}

func (s *ProfileService) GetPersonal(ctx context.Context, userID uuid.UUID) (*PersonalAccountDTO, error) {
	prof, err := s.Repository.FindByUserID(ctx, userID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrProfileNotFound, "Profile not found")
	}
	email, err := s.Identity.GetPrimaryEmail(ctx, userID)
	if err != nil {
		return nil, err
	}
	addr, err := s.Repository.FindAddressByUserID(ctx, userID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	var addrDTO *AddressDTO
	if addr != nil {
		addrDTO = s.buildAddressDTO(ctx, addr)
	}

	return &PersonalAccountDTO{
		UserID:        prof.UserID.String(),
		Email:         email.Email,
		EmailVerified: email.Verified,
		FullName:      prof.FullName,
		DisplayName:   prof.DisplayName,
		Username:      prof.Username,
		PhoneNumber:   prof.PhoneNumber,
		PhoneVerified: prof.PhoneVerif,
		ProfileImage:  prof.ProfileImage,
		Address:       addrDTO,
		CreatedAt:     prof.CreatedAt,
		UpdatedAt:     prof.UpdatedAt,
	}, nil
}

func (s *ProfileService) GetPublic(ctx context.Context, userID uuid.UUID) (*PublicProfileDTO, error) {
	prof, err := s.Repository.FindByUserID(ctx, userID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrProfileNotFound, "Profile not found")
	}
	return &PublicProfileDTO{
		UserID:       prof.UserID.String(),
		DisplayName:  prof.DisplayName,
		Username:     prof.Username,
		ProfileImage: prof.ProfileImage,
	}, nil
}

func (s *ProfileService) UpdatePersonal(ctx context.Context, userID uuid.UUID, req UpdateProfileRequest) (*PersonalAccountDTO, error) {
	prof, err := s.Repository.FindByUserID(ctx, userID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrProfileNotFound, "Profile not found")
	}

	if req.FullName != nil {
		trimmed := strings.TrimSpace(*req.FullName)
		if len(trimmed) < 2 {
			return nil, shared.NewValidationError("full_name must be at least 2 characters", nil)
		}
		prof.FullName = trimmed
	}

	if req.DisplayName != nil {
		trimmed := strings.TrimSpace(*req.DisplayName)
		if len(trimmed) < 2 {
			return nil, shared.NewValidationError("display_name must be at least 2 characters", nil)
		}
		prof.DisplayName = trimmed
	}

	if req.Username != nil {
		trimmed := strings.ToLower(strings.TrimSpace(*req.Username))
		if trimmed == "" {
			prof.Username = nil
		} else {
			if prof.Username == nil || *prof.Username != trimmed {
				existing, lookupErr := s.Repository.FindByUsername(ctx, trimmed)
				if lookupErr != nil && !errors.Is(lookupErr, ErrProfileNotFound) {
					return nil, shared.NewInternalError(lookupErr)
				}
				if existing != nil && existing.UserID != userID {
					return nil, shared.NewConflictError("Username is already taken")
				}
			}
			prof.Username = &trimmed
		}
	}

	if req.PhoneNumber != nil {
		phone := strings.TrimSpace(*req.PhoneNumber)
		if phone == "" {
			prof.PhoneNumber = ""
		} else {
			parsed, parseErr := phonenumbers.Parse(phone, "")
			if parseErr != nil || !phonenumbers.IsValidNumber(parsed) {
				return nil, shared.NewValidationError("Invalid international phone number (use E.164 format, e.g. +14155552671)", nil)
			}
			prof.PhoneNumber = phonenumbers.Format(parsed, phonenumbers.E164)
		}
	}

	if req.ProfileImage != nil {
		prof.ProfileImage = strings.TrimSpace(*req.ProfileImage)
	}

	prof.UpdatedAt = time.Now().UTC()

	if err := s.Repository.UpdateProfile(ctx, prof); err != nil {
		if shared.IsUniqueViolation(err) {
			return nil, shared.NewConflictError("Username is already taken")
		}
		return nil, shared.MapRepoError(err, ErrProfileNotFound, "Profile not found")
	}
	return s.GetPersonal(ctx, userID)
}

func (s *ProfileService) UpdateAddress(ctx context.Context, userID uuid.UUID, req UpdateAddressRequest) (*AddressDTO, error) {
	existing, err := s.Repository.FindAddressByUserID(ctx, userID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	addr := &UserAddress{UserID: userID}
	if existing != nil {
		*addr = *existing
	}

	if req.CountryID != nil {
		addr.CountryID = strings.TrimSpace(*req.CountryID)
	}
	if req.StateID != nil {
		addr.StateID = strings.TrimSpace(*req.StateID)
	}
	if req.CityID != nil {
		addr.CityID = strings.TrimSpace(*req.CityID)
	}
	if req.PostalCode != nil {
		addr.PostalCode = strings.TrimSpace(*req.PostalCode)
	}
	if req.StreetLine != nil {
		addr.StreetLine = strings.TrimSpace(*req.StreetLine)
	}

	if err := s.Repository.UpsertAddress(ctx, addr); err != nil {
		return nil, shared.NewInternalError(err)
	}
	return s.buildAddressDTO(ctx, addr), nil
}

func (s *ProfileService) buildAddressDTO(ctx context.Context, addr *UserAddress) *AddressDTO {
	dto := &AddressDTO{
		CountryID:  addr.CountryID,
		StateID:    addr.StateID,
		CityID:     addr.CityID,
		PostalCode: addr.PostalCode,
		StreetLine: addr.StreetLine,
	}
	if addr.CountryID != "" && s.Geography != nil {
		if country, err := s.Geography.GetCountryByISO2(ctx, addr.CountryID); err == nil && country != nil {
			dto.CountryName = country.Name
		}
	}
	return dto
}
