package handler

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/service"
	"gorm.io/gorm"
)

type TaxHandler struct {
	DB               *gorm.DB
	AppConfigService *service.AppConfigService
}

func NewTaxHandler(db *gorm.DB, appConfigService *service.AppConfigService) *TaxHandler {
	return &TaxHandler{DB: db, AppConfigService: appConfigService}
}

func (h *TaxHandler) GetTaxRates(c *gin.Context) {
	stateID := c.Query("stateId")
	capacityID := c.Query("capacityId")
	var rates []models.TaxRate

	query := h.DB.Model(&models.TaxRate{})
	if stateID != "" {
		query = query.Where("state_id = ?", stateID)
	}
	if capacityID != "" {
		query = query.Where("seat_capacity_id = ?", capacityID)
	}

	if err := query.Order("display_order ASC, created_at DESC").Find(&rates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	uniqueRates := []models.TaxRate{}
	seenDays := make(map[int]bool)
	for _, r := range rates {
		if !seenDays[r.TotalDays] {
			uniqueRates = append(uniqueRates, r)
			seenDays[r.TotalDays] = true
		}
	}

	c.JSON(http.StatusOK, uniqueRates)
}

func (h *TaxHandler) SaveTaxRate(c *gin.Context) {
	var req models.TaxRate
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if req.ID == 0 {
		if err := h.DB.Create(&req).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	} else {
		if err := h.DB.Save(&req).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}

	c.JSON(http.StatusOK, req)
}

func (h *TaxHandler) DeleteTaxRate(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.DB.Delete(&models.TaxRate{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

func (h *TaxHandler) GetTaxDurations(c *gin.Context) {
	var durations []models.TaxDuration
	h.DB.Find(&durations)
	c.JSON(http.StatusOK, durations)
}
