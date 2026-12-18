package models

import (
	"encoding/json"
	"time"
)

const (
	AdminRoleAdmin    = "ADMIN"
	AdminRoleEmployee = "EMPLOYEE"

	PermNone = "none"
	PermView = "view"
	PermFull = "full"

	SectionDashboard         = "dashboard"
	SectionDriverRequests    = "driver_requests"
	SectionInsuranceRequests = "insurance_requests"
	SectionStates            = "states"
	SectionBorders           = "borders"
	SectionCapacity          = "capacity"
	SectionTaxRates          = "tax_rates"
	SectionNotifications     = "notifications"
	SectionAppSettings       = "app_settings"
)

type AdminPermissions struct {
	Dashboard         string `json:"dashboard"`
	DriverRequests    string `json:"driver_requests"`
	InsuranceRequests string `json:"insurance_requests"`
	States            string `json:"states"`
	Borders           string `json:"borders"`
	Capacity          string `json:"capacity"`
	TaxRates          string `json:"tax_rates"`
	Notifications     string `json:"notifications"`
	AppSettings       string `json:"app_settings"`
}

func DefaultLockedPermissions() AdminPermissions {
	return AdminPermissions{
		Dashboard:         PermNone,
		DriverRequests:    PermNone,
		InsuranceRequests: PermNone,
		States:            PermNone,
		Borders:           PermNone,
		Capacity:          PermNone,
		TaxRates:          PermNone,
		Notifications:     PermNone,
		AppSettings:       PermNone,
	}
}

func FullPermissions() AdminPermissions {
	return AdminPermissions{
		Dashboard:         PermView,
		DriverRequests:    PermFull,
		InsuranceRequests: PermFull,
		States:            PermFull,
		Borders:           PermFull,
		Capacity:          PermFull,
		TaxRates:          PermFull,
		Notifications:     PermFull,
		AppSettings:       PermFull,
	}
}

func NormalizePermLevel(level string, viewOnlyAllowed bool) string {
	switch level {
	case PermFull:
		if viewOnlyAllowed {
			return PermView
		}
		return PermFull
	case PermView:
		return PermView
	default:
		return PermNone
	}
}

func (p AdminPermissions) Normalized() AdminPermissions {
	return AdminPermissions{
		Dashboard:         NormalizePermLevel(p.Dashboard, true),
		DriverRequests:    NormalizePermLevel(p.DriverRequests, false),
		InsuranceRequests: NormalizePermLevel(p.InsuranceRequests, false),
		States:            NormalizePermLevel(p.States, false),
		Borders:           NormalizePermLevel(p.Borders, false),
		Capacity:          NormalizePermLevel(p.Capacity, false),
		TaxRates:          NormalizePermLevel(p.TaxRates, false),
		Notifications:     NormalizePermLevel(p.Notifications, false),
		AppSettings:       NormalizePermLevel(p.AppSettings, false),
	}
}

func (p AdminPermissions) LevelFor(section string) string {
	switch section {
	case SectionDashboard:
		return p.Dashboard
	case SectionDriverRequests:
		return p.DriverRequests
	case SectionInsuranceRequests:
		return p.InsuranceRequests
	case SectionStates:
		return p.States
	case SectionBorders:
		return p.Borders
	case SectionCapacity:
		return p.Capacity
	case SectionTaxRates:
		return p.TaxRates
	case SectionNotifications:
		return p.Notifications
	case SectionAppSettings:
		return p.AppSettings
	default:
		return PermNone
	}
}

type AdminUser struct {
	ID                uint       `gorm:"primaryKey" json:"id"`
	Role              string     `gorm:"type:varchar(20);not null;default:'EMPLOYEE'" json:"role"`
	Username          *string    `gorm:"type:varchar(100);uniqueIndex" json:"username,omitempty"`
	FullName          string     `gorm:"type:varchar(150);not null" json:"fullName"`
	Age               int        `gorm:"default:0" json:"age"`
	Mobile            *string    `gorm:"type:varchar(20);uniqueIndex" json:"mobile,omitempty"`
	Email             string     `gorm:"type:varchar(150)" json:"email"`
	Address           string     `gorm:"type:text" json:"address"`
	AadhaarEnc        string     `gorm:"type:text" json:"-"`
	AadhaarHash       *string    `gorm:"type:varchar(64);uniqueIndex" json:"-"`
	AadhaarLast4      string     `gorm:"type:varchar(4)" json:"-"`
	PasswordHash      string     `gorm:"type:text;not null" json:"-"`
	IsActive          bool       `gorm:"not null;default:true" json:"isActive"`
	Require2FA        bool       `gorm:"column:require_2fa;not null;default:false" json:"require2fa"`
	TOTPEnabled       bool       `gorm:"column:totp_enabled;not null;default:false" json:"totpEnabled"`
	TOTPSecretEnc     string     `gorm:"column:totp_secret_enc;type:text" json:"-"`
	RecoveryCodesJSON string     `gorm:"column:recovery_codes_json;type:text" json:"-"`
	PermissionsJSON   string     `gorm:"type:text;not null;default:'{}'" json:"-"`
	TokenVersion      int        `gorm:"not null;default:1" json:"-"`
	FailedAttempts    int        `gorm:"not null;default:0" json:"failedAttempts"`
	LockedUntil       *time.Time `json:"lockedUntil,omitempty"`
	LastLoginAt       *time.Time `json:"lastLoginAt,omitempty"`
	LastLoginIP       string     `gorm:"type:varchar(64)" json:"lastLoginIp,omitempty"`
	CreatedAt         time.Time  `json:"createdAt"`
	UpdatedAt         time.Time  `json:"updatedAt"`
}

func (u *AdminUser) GetPermissions() AdminPermissions {
	if u.Role == AdminRoleAdmin {
		return FullPermissions()
	}
	p := DefaultLockedPermissions()
	if u.PermissionsJSON != "" {
		_ = json.Unmarshal([]byte(u.PermissionsJSON), &p)
	}
	return p.Normalized()
}

func (u *AdminUser) SetPermissions(p AdminPermissions) {
	norm := p.Normalized()
	b, _ := json.Marshal(norm)
	u.PermissionsJSON = string(b)
}

func (u *AdminUser) CanView(section string) bool {
	if u.Role == AdminRoleAdmin {
		return true
	}
	lvl := u.GetPermissions().LevelFor(section)
	return lvl == PermView || lvl == PermFull
}

func (u *AdminUser) CanEdit(section string) bool {
	if u.Role == AdminRoleAdmin {
		return true
	}
	return u.GetPermissions().LevelFor(section) == PermFull
}

func (u *AdminUser) AadhaarMasked() string {
	if len(u.AadhaarLast4) == 4 {
		return "XXXX-XXXX-" + u.AadhaarLast4
	}
	return ""
}

type AdminUserDTO struct {
	ID             uint             `json:"id"`
	Role           string           `json:"role"`
	Username       string           `json:"username,omitempty"`
	FullName       string           `json:"fullName"`
	Age            int              `json:"age"`
	Mobile         string           `json:"mobile,omitempty"`
	Email          string           `json:"email"`
	Address        string           `json:"address"`
	AadhaarMasked  string           `json:"aadhaarMasked,omitempty"`
	IsActive       bool             `json:"isActive"`
	Require2FA     bool             `json:"require2fa"`
	TOTPEnabled    bool             `json:"totpEnabled"`
	Permissions    AdminPermissions `json:"permissions"`
	FailedAttempts int              `json:"failedAttempts"`
	LockedUntil    *time.Time       `json:"lockedUntil,omitempty"`
	LastLoginAt    *time.Time       `json:"lastLoginAt,omitempty"`
	LastLoginIP    string           `json:"lastLoginIp,omitempty"`
	CreatedAt      time.Time        `json:"createdAt"`
	UpdatedAt      time.Time        `json:"updatedAt"`
}

func (u *AdminUser) ToDTO() AdminUserDTO {
	dto := AdminUserDTO{
		ID:             u.ID,
		Role:           u.Role,
		FullName:       u.FullName,
		Age:            u.Age,
		Email:          u.Email,
		Address:        u.Address,
		AadhaarMasked:  u.AadhaarMasked(),
		IsActive:       u.IsActive,
		Require2FA:     u.Require2FA,
		TOTPEnabled:    u.TOTPEnabled,
		Permissions:    u.GetPermissions(),
		FailedAttempts: u.FailedAttempts,
		LockedUntil:    u.LockedUntil,
		LastLoginAt:    u.LastLoginAt,
		LastLoginIP:    u.LastLoginIP,
		CreatedAt:      u.CreatedAt,
		UpdatedAt:      u.UpdatedAt,
	}
	if u.Username != nil {
		dto.Username = *u.Username
	}
	if u.Mobile != nil {
		dto.Mobile = *u.Mobile
	}
	return dto
}
