package repository

import (
	"github.com/mps/car-tax-backend/internal/models"
	"gorm.io/gorm"
)

type StateRepository struct {
	DB *gorm.DB
}

func NewStateRepository(db *gorm.DB) *StateRepository {

	return &StateRepository{
		DB: db,
	}
}

// Get All States (Distinct by ID, sorted by Order)
func (r *StateRepository) GetAllStates() ([]models.State, error) {

	var states []models.State

	err := r.DB.
		Order("display_order ASC, id DESC").
		Preload("EntryBorders").
		Preload("SeatCapacities").
		Find(&states).Error

	return states, err
}

// Create State
func (r *StateRepository) CreateState(state *models.State) error {
	return r.DB.Create(state).Error
}

// Update State
func (r *StateRepository) UpdateState(state *models.State) error {
	return r.DB.Save(state).Error
}

// Get State By Name
func (r *StateRepository) GetStateByName(name string) (*models.State, error) {
	var state models.State
	err := r.DB.Where("LOWER(state_name) = LOWER(?)", name).First(&state).Error
	if err != nil {
		return nil, err
	}
	return &state, nil
}

// Delete State (Hard Delete)
func (r *StateRepository) DeleteState(id uint) error {
	return r.DB.Transaction(func(tx *gorm.DB) error {
		// 1. Delete Tax Rates first (they depend on State and Capacity)
		if err := tx.Exec("DELETE FROM tax_rates WHERE state_id = ?", id).Error; err != nil {
			return err
		}
		// 2. Delete Entry Borders
		if err := tx.Exec("DELETE FROM entry_borders WHERE state_id = ?", id).Error; err != nil {
			return err
		}
		// 3. Delete Seat Capacities
		if err := tx.Exec("DELETE FROM seat_capacities WHERE state_id = ?", id).Error; err != nil {
			return err
		}
		// 4. Finally delete the State
		if err := tx.Exec("DELETE FROM states WHERE id = ?", id).Error; err != nil {
			return err
		}
		return nil
	})
}

// Get State By ID
func (r *StateRepository) GetStateByID(id uint) (*models.State, error) {

	var state models.State

	err := r.DB.
		First(&state, id).Error

	return &state, err
}

// Delete State (Soft Hide)
func (r *StateRepository) UpdateStatus(id uint, status bool) error {

	return r.DB.
		Model(&models.State{}).
		Where("id = ?", id).
		Update("is_active", status).Error
}
