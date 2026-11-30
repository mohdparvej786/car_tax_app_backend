package service

import (
	"errors"
	"github.com/mps/car-tax-backend/internal/admin/dto"
	"github.com/mps/car-tax-backend/internal/admin/repository"
	"github.com/mps/car-tax-backend/internal/models"
)

type StateService struct {
	Repo *repository.StateRepository
}

func NewStateService(repo *repository.StateRepository) *StateService {

	return &StateService{
		Repo: repo,
	}
}

// Get All States

func (s *StateService) GetAllStates() ([]models.State, error) {

	return s.Repo.GetAllStates()

}

// Create State

func (s *StateService) CreateState(
	req dto.CreateStateRequest,
) (*models.State, error) {

	// Check if name already exists
	existing, _ := s.Repo.GetStateByName(req.StateName)
	if existing != nil {
		return nil, errors.New("state with this name already exists")
	}

	state := &models.State{
		StateName:    req.StateName,
		DisplayOrder: req.DisplayOrder,
		IsActive:     true,
	}

	err := s.Repo.CreateState(state)
	if err != nil {
		return nil, err
	}

	return state, nil
}

// Update State Status

func (s *StateService) UpdateStatus(
	id uint,
	req dto.UpdateStateStatusRequest,
) error {

	return s.Repo.UpdateStatus(
		id,
		req.IsActive,
	)

}

func (s *StateService) GetStateByID(id uint) (*models.State, error) {
	return s.Repo.GetStateByID(id)
}

func (s *StateService) UpdateState(state *models.State) error {
	// Check if another state has this name
	existing, _ := s.Repo.GetStateByName(state.StateName)
	if existing != nil && existing.ID != state.ID {
		return errors.New("state with this name already exists")
	}
	return s.Repo.UpdateState(state)
}

func (s *StateService) DeleteState(id uint) error {
	return s.Repo.DeleteState(id)
}
