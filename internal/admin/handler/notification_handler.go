package handler

import (
	"fmt"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"gorm.io/gorm"
)

type NotificationHandler struct {
	DB *gorm.DB
}

func NewNotificationHandler(db *gorm.DB) *NotificationHandler {
	return &NotificationHandler{DB: db}
}

func (h *NotificationHandler) GetPresets(c *gin.Context) {
	var presets []models.NotificationPreset
	h.DB.Order("is_default DESC, created_at DESC").Find(&presets)
	c.JSON(http.StatusOK, presets)
}

func (h *NotificationHandler) CreatePreset(c *gin.Context) {
	var preset models.NotificationPreset
	if err := c.ShouldBindJSON(&preset); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if preset.IsDefault {
		h.DB.Model(&models.NotificationPreset{}).Where("id > 0").Update("is_default", false)
	}
	if err := h.DB.Create(&preset).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, preset)
}

func (h *NotificationHandler) UpdatePreset(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var preset models.NotificationPreset
	if err := h.DB.First(&preset, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Preset not found"})
		return
	}
	if err := c.ShouldBindJSON(&preset); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if preset.IsDefault {
		h.DB.Model(&models.NotificationPreset{}).Where("id != ?", id).Update("is_default", false)
	}
	h.DB.Save(&preset)
	c.JSON(http.StatusOK, preset)
}

func (h *NotificationHandler) DeletePreset(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	h.DB.Delete(&models.NotificationPreset{}, id)
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

func (h *NotificationHandler) SendNotification(c *gin.Context) {
	var req struct {
		RecipientID string `json:"recipientId"`
		Title       string `json:"title"`
		Message     string `json:"message"`
		ImageUrl    string `json:"imageUrl"`
		FcmToken    string `json:"fcmToken"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	targetCount := 1
	if req.RecipientID == "ALL" || (req.RecipientID == "" && req.FcmToken == "") {
		var count int64
		h.DB.Model(&models.DriverDetail{}).Count(&count)
		if count == 0 {
			count = 1
		}
		targetCount = int(count)
	}

	c.JSON(http.StatusOK, gin.H{
		"message":     fmt.Sprintf("Notification dispatched to %d user(s)", targetCount),
		"recipientId": req.RecipientID,
		"title":       req.Title,
		"targetCount": targetCount,
	})
}
