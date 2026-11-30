package models

import "time"

type AppSetting struct {
	ID uint `gorm:"primaryKey"`

	AppVersion        string
	AppChargeFee      string
	PaymentGatewayFee string
	GST               string
	AppOnOffFunction  string
	AppOffReason      string

	IsActive bool

	CreatedAt time.Time
	UpdatedAt time.Time
}
