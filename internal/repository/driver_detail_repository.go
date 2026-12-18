package repository

import (
	"github.com/mps/car-tax-backend/internal/models"
	"gorm.io/gorm"
)

type DriverDetailRepository struct {
	DB *gorm.DB
}

func NewDriverDetailRepository(db *gorm.DB) *DriverDetailRepository {
	return &DriverDetailRepository{DB: db}
}

func (r *DriverDetailRepository) Create(detail *models.DriverDetail) error {
	return r.DB.Create(detail).Error
}

func (r *DriverDetailRepository) GetAll(filters map[string]interface{}) ([]models.DriverDetail, error) {
	var details []models.DriverDetail
	query := r.DB.Model(&models.DriverDetail{})

	if v, ok := filters["vehicleNumber"]; ok && v != "" {
		query = query.Where("vehicle_number LIKE ?", "%"+v.(string)+"%")
	}
	if v, ok := filters["status"]; ok && v != "" {
		query = query.Where("payment_status = ?", v)
	}
	if v, ok := filters["state"]; ok && v != "" {
		query = query.Where("visiting_state = ?", v)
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
	err := query.Order("created_at " + sortOrder + ", id " + sortOrder).Find(&details).Error
	return details, err
}

func (r *DriverDetailRepository) UpdateStatus(id uint, status models.PaymentStatus) error {
	return r.DB.Model(&models.DriverDetail{}).Where("id = ?", id).Update("payment_status", status).Error
}

func (r *DriverDetailRepository) Delete(id uint) error {
	return r.DB.Delete(&models.DriverDetail{}, id).Error
}
