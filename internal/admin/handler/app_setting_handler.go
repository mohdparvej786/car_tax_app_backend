package handler

import (
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/admin/dto"
	"github.com/mps/car-tax-backend/internal/repository"
	"github.com/mps/car-tax-backend/internal/service"
)

type AppSettingHandler struct {
	Repo             *repository.AppConfigRepository
	AppConfigService *service.AppConfigService
}

func NewAppSettingHandler(repo *repository.AppConfigRepository, appConfigService *service.AppConfigService) *AppSettingHandler {
	return &AppSettingHandler{
		Repo:             repo,
		AppConfigService: appConfigService,
	}
}

func (h *AppSettingHandler) GetAppSetting(c *gin.Context) {
	setting, err := h.Repo.GetAppSetting()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	hasJson := false
	paths := []string{"./service_account.json", "/app/service_account.json", "../service_account.json"}
	for _, p := range paths {
		if _, statErr := os.Stat(p); statErr == nil {
			hasJson = true
			break
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"AppVersion":             setting.AppVersion,
		"AppChargeFee":           setting.AppChargeFee,
		"PaymentGatewayFee":      setting.PaymentGatewayFee,
		"GST":                    setting.GST,
		"AppOnOffFunction":       setting.AppOnOffFunction,
		"AppOffReason":           setting.AppOffReason,
		"ActivePaymentGateway":   setting.ActivePaymentGateway,
		"RazorpayMode":           setting.RazorpayMode,
		"RazorpayTestKeyID":      setting.RazorpayTestKeyID,
		"RazorpayTestKeySecret":  setting.RazorpayTestKeySecret,
		"RazorpayLiveKeyID":      setting.RazorpayLiveKeyID,
		"RazorpayLiveKeySecret":  setting.RazorpayLiveKeySecret,
		"RazorpayKeyID":          setting.RazorpayKeyID,
		"RazorpayKeySecret":      setting.RazorpayKeySecret,
		"UPIMode":                setting.UPIMode,
		"UPITestVpa":             setting.UPITestVpa,
		"UPITestName":            setting.UPITestName,
		"UPILiveVpa":             setting.UPILiveVpa,
		"UPILiveName":            setting.UPILiveName,
		"UPIVpa":                 setting.UPIVpa,
		"UPIName":                setting.UPIName,
		"HDFCSmartGatewayMode":   setting.HDFCSmartGatewayMode,
		"HDFCTestMerchantID":     setting.HDFCTestMerchantID,
		"HDFCTestApiKey":         setting.HDFCTestApiKey,
		"HDFCTestPaymentLinkUrl": setting.HDFCTestPaymentLinkUrl,
		"HDFCLiveMerchantID":     setting.HDFCLiveMerchantID,
		"HDFCLiveApiKey":         setting.HDFCLiveApiKey,
		"HDFCLivePaymentLinkUrl": setting.HDFCLivePaymentLinkUrl,
		"HDFCMerchantID":         setting.HDFCMerchantID,
		"HDFCApiKey":             setting.HDFCApiKey,
		"HDFCPaymentLinkUrl":     setting.HDFCPaymentLinkUrl,
		"PhonePeMerchantID":      setting.PhonePeMerchantID,
		"PaytmMerchantID":        setting.PaytmMerchantID,
		"CashfreeAppID":          setting.CashfreeAppID,
		"FirebaseServerKey":      setting.FirebaseServerKey,
		"HasFirebaseJson":        hasJson,
		"FirebaseJsonPath":       "./service_account.json",
	})
}

func (h *AppSettingHandler) UpdateAppSetting(c *gin.Context) {
	var req dto.UpdateAppSettingRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	setting, err := h.Repo.GetAppSetting()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	setting.AppVersion = req.AppVersion
	setting.AppChargeFee = req.AppChargeFee
	setting.PaymentGatewayFee = req.PaymentGatewayFee
	setting.GST = req.GST
	setting.AppOnOffFunction = req.AppOnOffFunction
	setting.AppOffReason = req.AppOffReason

	if req.ActivePaymentGateway != "" {
		setting.ActivePaymentGateway = req.ActivePaymentGateway
	}

	// Razorpay Mode & Credentials Sync
	if req.RazorpayMode != "" {
		setting.RazorpayMode = req.RazorpayMode
	}
	if req.RazorpayTestKeyID != "" {
		setting.RazorpayTestKeyID = req.RazorpayTestKeyID
	}
	setting.RazorpayTestKeySecret = req.RazorpayTestKeySecret
	if req.RazorpayLiveKeyID != "" {
		setting.RazorpayLiveKeyID = req.RazorpayLiveKeyID
	}
	setting.RazorpayLiveKeySecret = req.RazorpayLiveKeySecret

	if setting.RazorpayMode == "live" {
		if setting.RazorpayLiveKeyID != "" {
			setting.RazorpayKeyID = setting.RazorpayLiveKeyID
		}
		if setting.RazorpayLiveKeySecret != "" {
			setting.RazorpayKeySecret = setting.RazorpayLiveKeySecret
		}
	} else {
		if setting.RazorpayTestKeyID != "" {
			setting.RazorpayKeyID = setting.RazorpayTestKeyID
		}
		if setting.RazorpayTestKeySecret != "" {
			setting.RazorpayKeySecret = setting.RazorpayTestKeySecret
		}
	}

	if req.RazorpayKeyID != "" {
		setting.RazorpayKeyID = req.RazorpayKeyID
	}
	if req.RazorpayKeySecret != "" {
		setting.RazorpayKeySecret = req.RazorpayKeySecret
	}

	// UPI Mode & Credentials Sync
	if req.UPIMode != "" {
		setting.UPIMode = req.UPIMode
	}
	if req.UPITestVpa != "" {
		setting.UPITestVpa = req.UPITestVpa
	}
	if req.UPITestName != "" {
		setting.UPITestName = req.UPITestName
	}
	if req.UPILiveVpa != "" {
		setting.UPILiveVpa = req.UPILiveVpa
	}
	if req.UPILiveName != "" {
		setting.UPILiveName = req.UPILiveName
	}

	if setting.UPIMode == "live" {
		if setting.UPILiveVpa != "" {
			setting.UPIVpa = setting.UPILiveVpa
		}
		if setting.UPILiveName != "" {
			setting.UPIName = setting.UPILiveName
		}
	} else {
		if setting.UPITestVpa != "" {
			setting.UPIVpa = setting.UPITestVpa
		}
		if setting.UPITestName != "" {
			setting.UPIName = setting.UPITestName
		}
	}

	if req.UPIVpa != "" {
		setting.UPIVpa = req.UPIVpa
	}
	if req.UPIName != "" {
		setting.UPIName = req.UPIName
	}

	// HDFC Smart Gateway Mode & Credentials Sync
	if req.HDFCSmartGatewayMode != "" {
		setting.HDFCSmartGatewayMode = req.HDFCSmartGatewayMode
	}
	if req.HDFCTestMerchantID != "" {
		setting.HDFCTestMerchantID = req.HDFCTestMerchantID
	}
	setting.HDFCTestApiKey = req.HDFCTestApiKey
	if req.HDFCTestPaymentLinkUrl != "" {
		setting.HDFCTestPaymentLinkUrl = req.HDFCTestPaymentLinkUrl
	}
	if req.HDFCLiveMerchantID != "" {
		setting.HDFCLiveMerchantID = req.HDFCLiveMerchantID
	}
	setting.HDFCLiveApiKey = req.HDFCLiveApiKey
	if req.HDFCLivePaymentLinkUrl != "" {
		setting.HDFCLivePaymentLinkUrl = req.HDFCLivePaymentLinkUrl
	}

	if setting.HDFCSmartGatewayMode == "live" {
		if setting.HDFCLiveMerchantID != "" {
			setting.HDFCMerchantID = setting.HDFCLiveMerchantID
		}
		if setting.HDFCLiveApiKey != "" {
			setting.HDFCApiKey = setting.HDFCLiveApiKey
		}
		if setting.HDFCLivePaymentLinkUrl != "" {
			setting.HDFCPaymentLinkUrl = setting.HDFCLivePaymentLinkUrl
		}
	} else {
		if setting.HDFCTestMerchantID != "" {
			setting.HDFCMerchantID = setting.HDFCTestMerchantID
		}
		if setting.HDFCTestApiKey != "" {
			setting.HDFCApiKey = setting.HDFCTestApiKey
		}
		if setting.HDFCTestPaymentLinkUrl != "" {
			setting.HDFCPaymentLinkUrl = setting.HDFCTestPaymentLinkUrl
		}
	}

	if req.HDFCMerchantID != "" {
		setting.HDFCMerchantID = req.HDFCMerchantID
	}
	if req.HDFCApiKey != "" {
		setting.HDFCApiKey = req.HDFCApiKey
	}
	if req.HDFCPaymentLinkUrl != "" {
		setting.HDFCPaymentLinkUrl = req.HDFCPaymentLinkUrl
	}

	setting.PhonePeMerchantID = req.PhonePeMerchantID
	setting.PaytmMerchantID = req.PaytmMerchantID
	setting.CashfreeAppID = req.CashfreeAppID
	setting.FirebaseServerKey = req.FirebaseServerKey

	if err := h.Repo.UpdateAppSetting(setting); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}

	c.JSON(http.StatusOK, setting)
}

func (h *AppSettingHandler) UploadFirebaseJSON(c *gin.Context) {
	file, err := c.FormFile("jsonFile")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No JSON file uploaded"})
		return
	}

	dst := "./service_account.json"
	if err := c.SaveUploadedFile(file, dst); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save Firebase JSON file"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Firebase Admin SDK Service Account JSON uploaded & activated successfully!",
		"path":    dst,
		"hasJson": true,
	})
}
