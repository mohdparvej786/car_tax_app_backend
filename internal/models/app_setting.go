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

	ActivePaymentGateway  string `gorm:"default:'razorpay'"`
	RazorpayMode          string `gorm:"default:'test'"` // "test" or "live"
	RazorpayTestKeyID     string
	RazorpayTestKeySecret string
	RazorpayLiveKeyID     string
	RazorpayLiveKeySecret string
	RazorpayKeyID         string
	RazorpayKeySecret     string
	UPIVpa                string
	UPIName               string
	PhonePeMerchantID     string
	PaytmMerchantID       string
	CashfreeAppID         string

	IsActive bool

	CreatedAt time.Time
	UpdatedAt time.Time
}
