package geography

import "time"

type Country struct {
	ID         uint   `gorm:"primaryKey;autoIncrement"`
	SourceID   int64  `gorm:"index"`
	ISO2       string `gorm:"type:text;not null;uniqueIndex"`
	ISO3       string `gorm:"type:text;not null;uniqueIndex"`
	Name       string `gorm:"type:text;not null;index"`
	NativeName string `gorm:"type:text;not null;default:''"`
	FlagEmoji  string `gorm:"type:text;not null;default:''"`
	Currency   string `gorm:"type:text;not null;default:''"`
}

func (Country) TableName() string { return "countries" }

type CountryCallingCode struct {
	ID        uint   `gorm:"primaryKey;autoIncrement"`
	CountryID uint   `gorm:"not null;index"`
	DialCode  string `gorm:"type:text;not null;index"`
	Priority  int    `gorm:"not null;default:0"`
}

func (CountryCallingCode) TableName() string { return "country_calling_codes" }

type State struct {
	ID        uint   `gorm:"primaryKey;autoIncrement"`
	SourceID  int64  `gorm:"index"`
	CountryID uint   `gorm:"not null;index:idx_states_country_name"`
	Name      string `gorm:"type:text;not null;index:idx_states_country_name"`
	StateCode string `gorm:"type:text;not null;default:'';index"`
}

func (State) TableName() string { return "states" }

type County struct {
	ID       uint   `gorm:"primaryKey;autoIncrement"`
	StateID  uint   `gorm:"not null;index"`
	Name     string `gorm:"type:text;not null;index"`
	SourceID int64  `gorm:"index"`
}

func (County) TableName() string { return "counties" }

type City struct {
	ID        uint    `gorm:"primaryKey;autoIncrement"`
	SourceID  int64   `gorm:"index"`
	CountryID uint    `gorm:"not null;index:idx_cities_country_state"`
	StateID   *uint   `gorm:"index:idx_cities_country_state"`
	CountyID  *uint   `gorm:"index"`
	Name      string  `gorm:"type:text;not null;index"`
	Latitude  float64 `gorm:"not null;default:0"`
	Longitude float64 `gorm:"not null;default:0"`
}

func (City) TableName() string { return "cities" }

type PostalCode struct {
	ID         uint   `gorm:"primaryKey;autoIncrement"`
	CountryID  uint   `gorm:"not null;index:idx_postal_country_code"`
	StateID    *uint  `gorm:"index"`
	CityID     *uint  `gorm:"index"`
	PostalCode string `gorm:"type:text;not null;index:idx_postal_country_code"`
}

func (PostalCode) TableName() string { return "postal_codes" }

type Timezone struct {
	ID         uint   `gorm:"primaryKey;autoIncrement"`
	Identifier string `gorm:"type:text;not null;uniqueIndex"`
	GMTOffset  int    `gorm:"not null;default:0"`
}

func (Timezone) TableName() string { return "timezones" }

type CountryTimezone struct {
	ID         uint `gorm:"primaryKey;autoIncrement"`
	CountryID  uint `gorm:"not null;uniqueIndex:idx_country_tz"`
	TimezoneID uint `gorm:"not null;uniqueIndex:idx_country_tz"`
}

func (CountryTimezone) TableName() string { return "country_timezones" }

type GeoImport struct {
	ID         uint      `gorm:"primaryKey;autoIncrement"`
	Source     string    `gorm:"type:text;not null"`
	License    string    `gorm:"type:text;not null"`
	Version    string    `gorm:"type:text;not null"`
	CountryCnt int       `gorm:"not null"`
	StateCnt   int       `gorm:"not null"`
	CityCnt    int       `gorm:"not null"`
	ImportedAt time.Time `gorm:"not null"`
}

func (GeoImport) TableName() string { return "geo_imports" }

// ImportCountryInput matches dr5hn/countries-states-cities-database nested JSON structure.
type ImportCountryInput struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	ISO2      string `json:"iso2"`
	ISO3      string `json:"iso3"`
	PhoneCode string `json:"phonecode"`
	Currency  string `json:"currency"`
	Native    string `json:"native"`
	Emoji     string `json:"emoji"`
	Timezones []struct {
		ZoneName  string `json:"zoneName"`
		GMTOffset int    `json:"gmtOffset"`
	} `json:"timezones"`
	States []struct {
		ID        int64  `json:"id"`
		Name      string `json:"name"`
		ISO2      string `json:"iso2"`
		StateCode string `json:"state_code"`
		Cities    []struct {
			ID        int64  `json:"id"`
			Name      string `json:"name"`
			Latitude  string `json:"latitude"`
			Longitude string `json:"longitude"`
		} `json:"cities"`
	} `json:"states"`
}
