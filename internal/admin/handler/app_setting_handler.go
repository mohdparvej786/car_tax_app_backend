package handler

import (
	"net/http"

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
	c.JSON(http.StatusOK, setting)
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
	setting.RazorpayKeyID = req.RazorpayKeyID
	setting.RazorpayKeySecret = req.RazorpayKeySecret
	setting.UPIVpa = req.UPIVpa
	setting.UPIName = req.UPIName
	setting.PhonePeMerchantID = req.PhonePeMerchantID
	setting.PaytmMerchantID = req.PaytmMerchantID
	setting.CashfreeAppID = req.CashfreeAppID

	if err := h.Repo.UpdateAppSetting(setting); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if h.AppConfigService != nil {
		h.AppConfigService.InvalidateCache()
	}

	c.JSON(http.StatusOK, setting)
}
