package models

import "time"

type TaxDuration struct {
	ID uint `gorm:"primaryKey" json:"id"`

	SeatCapacityID uint `gorm:"index" json:"seatCapacityId"`

	DurationName string `json:"durationName"`

	TotalDays int `json:"totalDays"`

	TotalPayment string `json:"totalPayment"`

	DisplayOrder int `json:"displayOrder"`

	IsActive bool `gorm:"default:true" json:"isActive"`

	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}
