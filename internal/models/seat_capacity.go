package models

import "time"

type SeatCapacity struct {
	ID uint `gorm:"primaryKey"`

	StateID uint

	SeatCapacityName string

	DisplayOrder int

	IsActive bool

	TaxRates []TaxRate

	CreatedAt time.Time
	UpdatedAt time.Time
}
