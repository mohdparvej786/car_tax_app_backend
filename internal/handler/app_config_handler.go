package handler

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/service"
)

type AppConfigHandler struct {
	Service *service.AppConfigService
}

func NewAppConfigHandler(
	service *service.AppConfigService,
) *AppConfigHandler {

	return &AppConfigHandler{
		Service: service,
	}
}

func (h *AppConfigHandler) GetAppConfig(c *gin.Context) {

	response, err := h.Service.GetAppConfig()

	if err != nil {

		c.JSON(http.StatusInternalServerError, gin.H{
			"message": err.Error(),
		})

		return
	}

	c.JSON(http.StatusOK, response)

}
