package models

import "time"

type EntryBorder struct {
	ID uint `gorm:"primaryKey"`

	StateID uint `gorm:"index"`

	BorderName string

	DisplayOrder int `gorm:"index"`

	IsActive bool `gorm:"index;default:true"`

	CreatedAt time.Time
	UpdatedAt time.Time
}
