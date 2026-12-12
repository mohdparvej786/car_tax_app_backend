package handler

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/service"
	"gorm.io/gorm"
)

type CapacityHandler struct {
	DB               *gorm.DB
	AppConfigService *service.AppConfigService
}

func NewCapacityHandler(db *gorm.DB, appConfigService *service.AppConfigService) *CapacityHandler {
	return &CapacityHandler{DB: db, AppConfigService: appConfigService}
}

func (h *CapacityHandler) GetCapacities(c *gin.Context) {
	stateID := c.Query("stateId")
	var capacities []models.SeatCapacity
	query := h.DB.Order("display_order ASC")
	if stateID != "" {
		query = query.Where("state_id = ?", stateID)
	}
	if err := query.Find(&capacities).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, capacities)
}

func (h *CapacityHandler) CreateCapacity(c *gin.Context) {
	var cap models.SeatCapacity
	if err := c.ShouldBindJSON(&cap); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	cap.IsActive = true
	if err := h.DB.Create(&cap).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}
	c.JSON(http.StatusCreated, cap)
}

func (h *CapacityHandler) UpdateStatus(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req struct{ IsActive bool `json:"isActive"` }
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	h.DB.Model(&models.SeatCapacity{}).Where("id = ?", id).Update("is_active", req.IsActive)
	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}
	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}

func (h *CapacityHandler) DeleteCapacity(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	h.DB.Transaction(func(tx *gorm.DB) error {
		tx.Where("seat_capacity_id = ?", id).Delete(&models.TaxRate{})
		return tx.Delete(&models.SeatCapacity{}, id).Error
	})
	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}
