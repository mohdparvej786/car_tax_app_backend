package handler

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/mps/car-tax-backend/internal/admin/dto"
	"github.com/mps/car-tax-backend/internal/admin/service"
)

type StateHandler struct {
	Service *service.StateService
}

func NewStateHandler(
	service *service.StateService,
) *StateHandler {

	return &StateHandler{
		Service: service,
	}
}

// GET /api/v1/admin/states

func (h *StateHandler) GetStates(c *gin.Context) {

	states, err := h.Service.GetAllStates()

	if err != nil {

		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})

		return
	}

	c.JSON(http.StatusOK, states)

}

// POST /api/v1/admin/states

func (h *StateHandler) CreateState(c *gin.Context) {

	var request dto.CreateStateRequest

	if err := c.ShouldBindJSON(&request); err != nil {

		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})

		return
	}

	state, err := h.Service.CreateState(request)

	if err != nil {

		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})

		return
	}

	c.JSON(http.StatusCreated, state)

}

// PUT /api/v1/admin/states/:id

func (h *StateHandler) UpdateState(c *gin.Context) {

	id, _ := strconv.Atoi(c.Param("id"))

	var request dto.CreateStateRequest // Reusing same DTO for simplicity

	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	state, err := h.Service.GetStateByID(uint(id))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		return
	}

	state.StateName = request.StateName
	state.DisplayOrder = request.DisplayOrder

	err = h.Service.UpdateState(state)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, state)
}

// DELETE /api/v1/admin/states/:id

func (h *StateHandler) DeleteState(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	err := h.Service.DeleteState(uint(id))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

// PUT /api/v1/admin/states/:id/status

func (h *StateHandler) UpdateStatus(c *gin.Context) {

	id, err := strconv.Atoi(c.Param("id"))

	if err != nil {

		c.JSON(http.StatusBadRequest, gin.H{
			"error": "invalid id",
		})

		return
	}

	var request dto.UpdateStateStatusRequest

	if err := c.ShouldBindJSON(&request); err != nil {

		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})

		return
	}

	err = h.Service.UpdateStatus(
		uint(id),
		request,
	)

	if err != nil {

		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})

		return
	}

	c.JSON(http.StatusOK, gin.H{

		"message": "State status updated",
	})

}
