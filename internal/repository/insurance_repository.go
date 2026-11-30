package repository

import (
	"github.com/mps/car-tax-backend/internal/models"
	"gorm.io/gorm"
)

type InsuranceRepository struct {
	DB *gorm.DB
}

func NewInsuranceRepository(db *gorm.DB) *InsuranceRepository {
	return &InsuranceRepository{DB: db}
}

func (r *InsuranceRepository) Create(req *models.InsuranceRequest) error {
	return r.DB.Create(req).Error
}

func (r *InsuranceRepository) GetAll(filters map[string]interface{}) ([]models.InsuranceRequest, error) {
	var requests []models.InsuranceRequest
	query := r.DB.Model(&models.InsuranceRequest{})

	sortOrder := "ASC"
	if s, ok := filters["sort"]; ok && s == "stack" {
		sortOrder = "DESC"
	}

	err := query.Order("created_at " + sortOrder).Find(&requests).Error
	return requests, err
}

func (r *InsuranceRepository) UpdateStatus(id uint, status string) error {
	return r.DB.Model(&models.InsuranceRequest{}).Where("id = ?", id).Update("status", status).Error
}

func (r *InsuranceRepository) Delete(id uint) error {
	return r.DB.Delete(&models.InsuranceRequest{}, id).Error
}
