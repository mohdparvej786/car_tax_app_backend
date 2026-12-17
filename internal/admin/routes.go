package admin

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/mps/car-tax-backend/internal/admin/handler"
)

func RegisterAdminRoutes(
	router *gin.Engine,
	db *gorm.DB,
	stateHandler *handler.StateHandler,
	appSettingHandler *handler.AppSettingHandler,
	borderHandler *handler.BorderHandler,
	capacityHandler *handler.CapacityHandler,
	taxHandler *handler.TaxHandler,
	requestHandler *handler.RequestHandler,
) {

	notificationHandler := handler.NewNotificationHandler(db)

	admin := router.Group("/api/v1/admin")
	{

		settings := admin.Group("/settings")
		{
			settings.GET("", appSettingHandler.GetAppSetting)
			settings.PUT("", appSettingHandler.UpdateAppSetting)
			settings.POST("/upload-firebase-json", appSettingHandler.UploadFirebaseJSON)
		}

		states := admin.Group("/states")
		{
			states.GET("", stateHandler.GetStates)
			states.POST("", stateHandler.CreateState)
			states.PUT("/:id", stateHandler.UpdateState)
			states.DELETE("/:id", stateHandler.DeleteState)
			states.PUT("/:id/status", stateHandler.UpdateStatus)
		}

		borders := admin.Group("/borders")
		{
			borders.GET("", borderHandler.GetBorders)
			borders.POST("", borderHandler.CreateBorder)
			borders.PUT("/:id", borderHandler.UpdateBorder)
			borders.DELETE("/:id", borderHandler.DeleteBorder)
		}

		capacities := admin.Group("/capacities")
		{
			capacities.GET("", capacityHandler.GetCapacities)
			capacities.POST("", capacityHandler.CreateCapacity)
			capacities.PUT("/:id/status", capacityHandler.UpdateStatus)
			capacities.DELETE("/:id", capacityHandler.DeleteCapacity)
		}

		tax := admin.Group("/tax")
		{
			tax.GET("/durations", taxHandler.GetTaxDurations)
			tax.GET("/rates", taxHandler.GetTaxRates)
			tax.POST("/rates", taxHandler.SaveTaxRate)
			tax.DELETE("/rates/:id", taxHandler.DeleteTaxRate)
		}

		// New: Requests Management
		requests := admin.Group("/requests")
		{
			requests.GET("/drivers", requestHandler.GetDriverDetails)
			requests.PUT("/drivers/:id/status", requestHandler.UpdateDriverStatus)
			requests.DELETE("/drivers/:id", requestHandler.DeleteDriverDetail)
			requests.POST("/drivers/:id/upload-pdf", requestHandler.UploadDriverPDF)

			requests.GET("/insurance", requestHandler.GetInsuranceRequests)
			requests.PUT("/insurance/:id/status", requestHandler.UpdateInsuranceStatus)
			requests.DELETE("/insurance/:id", requestHandler.DeleteInsuranceRequest)
			requests.POST("/insurance/:id/upload-pdf", requestHandler.UploadInsurancePDF)
		}

		notifications := admin.Group("/notifications")
		{
			notifications.GET("/presets", notificationHandler.GetPresets)
			notifications.POST("/presets", notificationHandler.CreatePreset)
			notifications.PUT("/presets/:id", notificationHandler.UpdatePreset)
			notifications.DELETE("/presets/:id", notificationHandler.DeletePreset)
			notifications.POST("/send", notificationHandler.SendNotification)
		}

		// PDF serving
		admin.Static("/pdfs", "./uploads/pdfs")
	}
}
