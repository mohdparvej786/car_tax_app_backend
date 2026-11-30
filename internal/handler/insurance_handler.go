package handler

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/repository"
)

type InsuranceHandler struct {
	Repo *repository.InsuranceRepository
}

func NewInsuranceHandler(repo *repository.InsuranceRepository) *InsuranceHandler {
	return &InsuranceHandler{Repo: repo}
}

func (h *InsuranceHandler) SubmitInsuranceRequest(c *gin.Context) {
	var input models.InsuranceRequest
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.Repo.Create(&input); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, input)
}
