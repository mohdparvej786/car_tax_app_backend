package models

import "time"

type State struct {
	ID uint `gorm:"primaryKey"`

	StateName string

	DisplayOrder int

	IsActive bool

	EntryBorders []EntryBorder

	SeatCapacities []SeatCapacity

	CreatedAt time.Time
	UpdatedAt time.Time
}
