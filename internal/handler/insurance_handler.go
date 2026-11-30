package handler

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/repository"
)

type PolicyHandler struct {
	Repo *repository.PolicyRepository
}

type InsuranceHandler = PolicyHandler

func NewPolicyHandler(repo *repository.PolicyRepository) *PolicyHandler {
	return &PolicyHandler{Repo: repo}
}

func NewInsuranceHandler(repo *repository.InsuranceRepository) *InsuranceHandler {
	return NewPolicyHandler(repo)
}

func (h *PolicyHandler) SubmitPolicyRequest(c *gin.Context) {
	var input models.PolicyRequest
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

func (h *PolicyHandler) SubmitInsuranceRequest(c *gin.Context) {
	h.SubmitPolicyRequest(c)
}
