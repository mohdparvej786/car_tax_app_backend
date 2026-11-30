package routes

import (
	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/handler"
)

func AppRoutes(
	router *gin.Engine,
	appConfigHandler *handler.AppConfigHandler,
	driverHandler *handler.DriverHandler,
	policyHandler *handler.PolicyHandler,
) {

	api := router.Group("/api/v1")
	{
		api.GET("/app/config", appConfigHandler.GetAppConfig)

		// App Submissions
		api.POST("/driver/submit", driverHandler.SubmitDriverDetail)
		api.POST("/policy/submit", policyHandler.SubmitPolicyRequest)
		api.POST("/insurance/submit", policyHandler.SubmitPolicyRequest)
	}
}
