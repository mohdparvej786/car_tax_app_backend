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
	RazorpayMode          string `gorm:"default:'live'"` // "test" or "live"
	RazorpayTestKeyID     string
	RazorpayTestKeySecret string
	RazorpayLiveKeyID     string
	RazorpayLiveKeySecret string
	RazorpayKeyID         string
	RazorpayKeySecret     string

	UPIMode               string `gorm:"default:'live'"` // "test" or "live"
	UPITestVpa            string
	UPITestName           string
	UPILiveVpa            string
	UPILiveName           string
	UPIVpa                string
	UPIName               string

	HDFCSmartGatewayMode   string `gorm:"default:'live'"` // "test" or "live"
	HDFCTestMerchantID     string
	HDFCTestApiKey         string
	HDFCTestPaymentLinkUrl string
	HDFCLiveMerchantID     string
	HDFCLiveApiKey         string
	HDFCLivePaymentLinkUrl string
	HDFCMerchantID         string
	HDFCApiKey             string
	HDFCPaymentLinkUrl     string

	PhonePeMerchantID     string
	PaytmMerchantID       string
	CashfreeAppID         string
	FirebaseServerKey     string

	IsActive bool

	CreatedAt time.Time
	UpdatedAt time.Time
}
