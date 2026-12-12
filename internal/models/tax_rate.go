package models

import "time"

type TaxRate struct {
	ID uint `gorm:"primaryKey" json:"id"`

	StateID uint `gorm:"index" json:"stateId"`

	SeatCapacityID uint `gorm:"index" json:"seatCapacityId"`

	DurationName string `json:"durationName"`

	TotalDays int `json:"totalDays"`

	TotalPayment string `json:"totalPayment"`

	DisplayOrder int `gorm:"index" json:"displayOrder"`

	IsActive bool `gorm:"index;default:true" json:"isActive"`

	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}
