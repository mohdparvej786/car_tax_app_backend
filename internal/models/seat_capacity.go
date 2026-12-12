package models

import "time"

type SeatCapacity struct {
	ID uint `gorm:"primaryKey"`

	StateID uint `gorm:"index"`

	SeatCapacityName string

	DisplayOrder int `gorm:"index"`

	IsActive bool `gorm:"index;default:true"`

	TaxRates []TaxRate

	CreatedAt time.Time
	UpdatedAt time.Time
}
