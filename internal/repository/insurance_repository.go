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

	if v, ok := filters["vehicleNumber"]; ok && v != "" {
		query = query.Where("vehicle_number LIKE ?", "%"+v.(string)+"%")
	}
	if v, ok := filters["status"]; ok && v != "" {
		query = query.Where("status = ?", v)
	}
	if v, ok := filters["fromDate"]; ok && v != "" {
		fromDateStr := v.(string)
		if len(fromDateStr) == 10 {
			fromDateStr += " 00:00:00.000000"
		}
		query = query.Where("created_at >= ?", fromDateStr)
	}
	if v, ok := filters["toDate"]; ok && v != "" {
		toDateStr := v.(string)
		if len(toDateStr) == 10 {
			toDateStr += " 23:59:59.999999"
		}
		query = query.Where("created_at <= ?", toDateStr)
	}

	sortOrder := "DESC"
	if s, ok := filters["sort"]; ok && s == "stack" {
		sortOrder = "ASC"
	}

	// Order with microsecond precision
	err := query.Order("created_at " + sortOrder + ", id " + sortOrder).Find(&requests).Error
	return requests, err
}

func (r *PolicyRepository) UpdateStatus(id uint, status string) error {
	return r.DB.Model(&models.PolicyRequest{}).Where("id = ?", id).Update("status", status).Error
}

func (r *PolicyRepository) Delete(id uint) error {
	return r.DB.Delete(&models.PolicyRequest{}, id).Error
}
