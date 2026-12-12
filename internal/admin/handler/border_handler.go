package handler

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/admin/dto"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/service"
	"gorm.io/gorm"
)

type BorderHandler struct {
	DB               *gorm.DB
	AppConfigService *service.AppConfigService
}

func NewBorderHandler(db *gorm.DB, appConfigService *service.AppConfigService) *BorderHandler {
	return &BorderHandler{DB: db, AppConfigService: appConfigService}
}

func (h *BorderHandler) GetBorders(c *gin.Context) {
	stateIDStr := c.Query("stateId")
	var borders []models.EntryBorder
	query := h.DB.Order("display_order ASC")

	if stateIDStr != "" {
		stateID, _ := strconv.Atoi(stateIDStr)
		query = query.Where("state_id = ?", stateID)
	}

	if err := query.Find(&borders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, borders)
}

func (h *BorderHandler) CreateBorder(c *gin.Context) {
	var req dto.CreateBorderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	border := models.EntryBorder{
		StateID:      req.StateID,
		BorderName:   req.BorderName,
		DisplayOrder: req.DisplayOrder,
		IsActive:     true,
	}

	if err := h.DB.Create(&border).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}
	c.JSON(http.StatusCreated, border)
}

func (h *BorderHandler) UpdateBorder(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req dto.UpdateBorderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.DB.Model(&models.EntryBorder{}).Where("id = ?", id).Updates(map[string]interface{}{
		"border_name":   req.BorderName,
		"display_order": req.DisplayOrder,
		"is_active":     req.IsActive,
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}
	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}

func (h *BorderHandler) DeleteBorder(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	h.DB.Delete(&models.EntryBorder{}, id)
	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}
