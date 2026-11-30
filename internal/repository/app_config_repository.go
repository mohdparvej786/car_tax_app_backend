package repository

import (
	"github.com/mps/car-tax-backend/internal/models"
	"gorm.io/gorm"
)

type AppConfigRepository struct {
	DB *gorm.DB
}

func NewAppConfigRepository(db *gorm.DB) *AppConfigRepository {
	return &AppConfigRepository{
		DB: db,
	}
}

// Get App Settings
func (r *AppConfigRepository) GetAppSetting() (*models.AppSetting, error) {

	var setting models.AppSetting

	err := r.DB.
		Where("is_active = ?", true).
		First(&setting).Error

	// Agar database me setting nahi hai
	if err == gorm.ErrRecordNotFound {

		return &models.AppSetting{
			AppVersion:        "",
			AppChargeFee:      "",
			PaymentGatewayFee: "",
			GST:               "",
			AppOnOffFunction:  "off",
			AppOffReason:      "Configuration not available",
		}, nil
	}

	return &setting, err
}

func (r *AppConfigRepository) UpdateAppSetting(setting *models.AppSetting) error {

	return r.DB.
		Save(setting).Error
}

// Get All States With Complete Data
func (r *AppConfigRepository) GetStates() ([]models.State, error) {

	var states []models.State

	err := r.DB.
		Where("is_active = ?", true).
		Order("display_order ASC").
		Preload("EntryBorders", func(db *gorm.DB) *gorm.DB {

			return db.
				Where("is_active = ?", true).
				Order("display_order ASC")

		}).
		Preload("SeatCapacities", func(db *gorm.DB) *gorm.DB {

			return db.
				Where("is_active = ?", true).
				Order("display_order ASC").
				Preload("TaxRates", func(db *gorm.DB) *gorm.DB {

					return db.
						Where("is_active = ?", true).
						Order("display_order ASC")

				})

		}).
		Find(&states).Error

	return states, err
}
