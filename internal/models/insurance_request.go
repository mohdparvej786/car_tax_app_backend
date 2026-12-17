package models

import (
	"time"
)

type PolicyRequest struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	VehicleNumber  string    `gorm:"not null;index" json:"vehicleNumber"`
	WhatsappNumber string    `gorm:"not null" json:"whatsappNumber"`
	Status         string    `gorm:"default:'PENDING'" json:"status"`
	FCMToken       string    `json:"fcmToken"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

type InsuranceRequest = PolicyRequest
