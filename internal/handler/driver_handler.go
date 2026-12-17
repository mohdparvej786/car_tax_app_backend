package handler

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/repository"
)

type DriverHandler struct {
	Repo *repository.DriverDetailRepository
}

func NewDriverHandler(repo *repository.DriverDetailRepository) *DriverHandler {
	return &DriverHandler{Repo: repo}
}

func (h *DriverHandler) SubmitDriverDetail(c *gin.Context) {
	var input struct {
		VisitingState  string  `json:"visitingState" binding:"required"`
		VehicleNumber  string  `json:"vehicleNumber" binding:"required"`
		SeatCapacity   int     `json:"seatCapacity" binding:"required"`
		WhatsappNumber string  `json:"whatsappNumber" binding:"required"`
		EntryBorder    string  `json:"entryBorder" binding:"required"`
		TaxDuration    string  `json:"taxDuration" binding:"required"`
		TaxFromDate    string  `json:"taxFromDate" binding:"required"`
		TaxToDate      string  `json:"taxToDate" binding:"required"`
		TotalPayment   float64 `json:"totalPayment" binding:"required"`
		FCMToken       string  `json:"fcmToken"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	fromDate, _ := time.Parse("2006-01-02", input.TaxFromDate)
	toDate, _ := time.Parse("2006-01-02", input.TaxToDate)

	detail := &models.DriverDetail{
		VisitingState:  input.VisitingState,
		VehicleNumber:  input.VehicleNumber,
		SeatCapacity:   input.SeatCapacity,
		WhatsappNumber: input.WhatsappNumber,
		EntryBorder:    input.EntryBorder,
		TaxDuration:    input.TaxDuration,
		TaxFromDate:    fromDate,
		TaxToDate:      toDate,
		TotalPayment:   input.TotalPayment,
		PaymentStatus:  models.PaymentStatusPending,
		FCMToken:       input.FCMToken,
	}

	if err := h.Repo.Create(detail); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, detail)
}
