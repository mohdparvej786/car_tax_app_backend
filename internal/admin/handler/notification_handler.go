package handler

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/service"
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

	var appSetting models.AppSetting
	h.DB.First(&appSetting)
	serverKey := appSetting.FirebaseServerKey

	targetToken := req.FcmToken
	targetCount := 1

	if req.RecipientID == "ALL" || (req.RecipientID == "" && targetToken == "") {
		targetToken = "/topics/all_users"
		var count int64
		h.DB.Model(&models.DriverDetail{}).Count(&count)
		if count > 0 {
			targetCount = int(count)
		}
	} else if targetToken == "" && req.RecipientID != "" {
		var driver models.DriverDetail
		if err := h.DB.Where("vehicle_number = ? OR whatsapp_number = ?", req.RecipientID, req.RecipientID).First(&driver).Error; err == nil && driver.FCMToken != "" {
			targetToken = driver.FCMToken
		} else {
			targetToken = "/topics/all_users"
		}
	}

	fcmSvc := service.NewFCMService("./service_account.json")
	go func() {
		// Try FCM HTTP v1 OAuth2 API first (Service Account JSON)
		err := fcmSvc.SendPushNotification(targetToken, req.Title, req.Message, req.ImageUrl)
		if err != nil {
			// Fallback to FCM Legacy Server Key
			dispatchFCM(serverKey, targetToken, req.Title, req.Message, req.ImageUrl)
		}
	}()

	c.JSON(http.StatusOK, gin.H{
		"message":     fmt.Sprintf("Push Notification dispatched to %d device(s)", targetCount),
		"recipientId": req.RecipientID,
		"title":       req.Title,
		"targetCount": targetCount,
	})
}

func dispatchFCM(serverKey string, targetToken string, title string, body string, imageUrl string) {
	if serverKey == "" {
		log.Printf("📢 [FCM DISPATCH] (No ServerKey configured in Admin) -> Target: %s, Title: %s, Body: %s", targetToken, title, body)
		return
	}

	payload := map[string]interface{}{
		"to": targetToken,
		"notification": map[string]interface{}{
			"title": title,
			"body":  body,
			"image": imageUrl,
		},
		"data": map[string]interface{}{
			"title": title,
			"body":  body,
			"image": imageUrl,
		},
		"priority": "high",
	}

	jsonBytes, err := json.Marshal(payload)
	if err != nil {
		log.Printf("FCM JSON Marshal Error: %v", err)
		return
	}

	req, err := http.NewRequest("POST", "https://fcm.googleapis.com/fcm/send", bytes.NewBuffer(jsonBytes))
	if err != nil {
		log.Printf("FCM Request Error: %v", err)
		return
	}

	req.Header.Set("Authorization", "key="+serverKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("FCM Post Error: %v", err)
		return
	}
	defer resp.Body.Close()

	log.Printf("📢 [FCM DISPATCH SUCCESS] Status: %s for target %s", resp.Status, targetToken)
}
