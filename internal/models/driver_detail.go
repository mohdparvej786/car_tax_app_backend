package models

import (
	"time"
)

type PaymentStatus string

const (
	PaymentStatusPending  PaymentStatus = "PENDING"
	PaymentStatusSuccess  PaymentStatus = "SUCCESS"
	PaymentStatusFailed   PaymentStatus = "FAILED"
	PaymentStatusRefunded PaymentStatus = "REFUNDED"
)

type DriverDetail struct {
	ID             uint          `gorm:"primaryKey" json:"id"`
	VisitingState  string        `gorm:"not null" json:"visitingState"`
	VehicleNumber  string        `gorm:"not null;index" json:"vehicleNumber"`
	SeatCapacity   int           `gorm:"not null" json:"seatCapacity"`
	WhatsappNumber string        `gorm:"not null" json:"whatsappNumber"`
	EntryBorder    string        `gorm:"not null" json:"entryBorder"`
	TaxDuration    string        `gorm:"not null" json:"taxDuration"`
	TaxFromDate    time.Time     `gorm:"not null" json:"taxFromDate"`
	TaxToDate      time.Time     `gorm:"not null" json:"taxToDate"`
	TotalPayment   float64       `gorm:"not null" json:"totalPayment"`
	PaymentStatus  PaymentStatus `gorm:"type:varchar(20);default:'PENDING'" json:"paymentStatus"`
	FCMToken       string        `json:"fcmToken"`
	CreatedAt      time.Time     `json:"createdAt"`
	UpdatedAt      time.Time     `json:"updatedAt"`
}
