package models

import "time"

type EntryBorder struct {
	ID uint `gorm:"primaryKey"`

	StateID uint

	BorderName string

	DisplayOrder int

	IsActive bool

	CreatedAt time.Time
	UpdatedAt time.Time
}
