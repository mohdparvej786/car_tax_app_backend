package repository

import (
	"github.com/mps/car-tax-backend/internal/models"
	"gorm.io/gorm"
)

type PolicyRepository struct {
	DB *gorm.DB
}

type InsuranceRepository = PolicyRepository

func NewPolicyRepository(db *gorm.DB) *PolicyRepository {
	return &PolicyRepository{DB: db}
}

func NewInsuranceRepository(db *gorm.DB) *InsuranceRepository {
	return NewPolicyRepository(db)
}

func (r *PolicyRepository) Create(req *models.PolicyRequest) error {
	return r.DB.Create(req).Error
}

func (r *PolicyRepository) GetAll(filters map[string]interface{}) ([]models.PolicyRequest, error) {
	var requests []models.PolicyRequest
	query := r.DB.Model(&models.PolicyRequest{})

	sortOrder := "ASC"
	if s, ok := filters["sort"]; ok && s == "stack" {
		sortOrder = "DESC"
	}

	err := query.Order("created_at " + sortOrder).Find(&requests).Error
	return requests, err
}

func (r *PolicyRepository) UpdateStatus(id uint, status string) error {
	return r.DB.Model(&models.PolicyRequest{}).Where("id = ?", id).Update("status", status).Error
}

func (r *PolicyRepository) Delete(id uint) error {
	return r.DB.Delete(&models.PolicyRequest{}, id).Error
}
