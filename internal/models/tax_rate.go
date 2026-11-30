package models

import "time"

type TaxRate struct {
	ID uint `gorm:"primaryKey" json:"id"`

	StateID uint `json:"stateId"`

	SeatCapacityID uint `json:"seatCapacityId"`

	DurationName string `json:"durationName"`

	TotalDays int `json:"totalDays"`

	TotalPayment string `json:"totalPayment"`

	DisplayOrder int `json:"displayOrder"`

	IsActive bool `gorm:"default:true" json:"isActive"`

	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}
