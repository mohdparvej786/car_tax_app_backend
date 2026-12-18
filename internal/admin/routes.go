package admin

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/mps/car-tax-backend/internal/admin/handler"
	"github.com/mps/car-tax-backend/internal/middleware"
	"github.com/mps/car-tax-backend/internal/models"
)

func RegisterAdminRoutes(
	router *gin.Engine,
	db *gorm.DB,
	authMW *middleware.AuthMiddleware,
	authHandler *handler.AuthHandler,
	employeeHandler *handler.EmployeeHandler,
	stateHandler *handler.StateHandler,
	appSettingHandler *handler.AppSettingHandler,
	borderHandler *handler.BorderHandler,
	capacityHandler *handler.CapacityHandler,
	taxHandler *handler.TaxHandler,
	requestHandler *handler.RequestHandler,
) {

	notificationHandler := handler.NewNotificationHandler(db)

	admin := router.Group("/api/v1/admin")
	admin.Use(middleware.SecurityHeaders())
	{
		// Public Authentication Routes (rate-limited + account lockout inside handler)
		auth := admin.Group("/auth")
		{
			auth.POST("/login", authHandler.Login)
			auth.POST("/logout", authHandler.Logout)

			// Requires short-lived pending_2fa cookie only
			pending := auth.Group("")
			pending.Use(authMW.RequirePending2FA())
			{
				pending.POST("/2fa/setup", authHandler.Setup2FA)
				pending.POST("/2fa/enable", authHandler.Enable2FA)
				pending.POST("/2fa/verify", authHandler.Verify2FA)
			}

			// Requires full authenticated session cookie
			authed := auth.Group("")
			authed.Use(authMW.RequireAuth())
			{
				authed.GET("/me", authHandler.Me)
				authed.POST("/change-password", authHandler.ChangeOwnPassword)
			}
		}

		// Everything below STRICTLY requires a full authenticated session cookie
		secured := admin.Group("")
		secured.Use(authMW.RequireAuth())
		{
			// Admin-Only: Employees Management & Audit Logs
			adminOnly := secured.Group("")
			adminOnly.Use(authMW.RequireAdmin())
			{
				employees := adminOnly.Group("/employees")
				{
					employees.GET("", employeeHandler.ListEmployees)
					employees.POST("", employeeHandler.CreateEmployee)
					employees.PUT("/:id", employeeHandler.UpdateEmployee)
					employees.GET("/:id/aadhaar", employeeHandler.RevealAadhaar)
					employees.POST("/:id/reset-2fa", employeeHandler.ResetEmployee2FA)
					employees.DELETE("/:id", employeeHandler.DeleteEmployee)
				}
				adminOnly.GET("/audit-logs", employeeHandler.ListAuditLogs)
			}

			// App Settings
			settings := secured.Group("/settings")
			{
				settings.GET("", authMW.RequirePermission(models.SectionAppSettings, models.PermView), appSettingHandler.GetAppSetting)
				settings.PUT("", authMW.RequirePermission(models.SectionAppSettings, models.PermFull), authMW.AuditAction("SETTINGS_UPDATED"), appSettingHandler.UpdateAppSetting)
				settings.POST("/upload-firebase-json", authMW.RequirePermission(models.SectionAppSettings, models.PermFull), authMW.AuditAction("FIREBASE_JSON_UPLOADED"), appSettingHandler.UploadFirebaseJSON)
			}

			// States Master
			states := secured.Group("/states")
			{
				states.GET("", authMW.RequirePermission(models.SectionStates, models.PermView), stateHandler.GetStates)
				states.POST("", authMW.RequirePermission(models.SectionStates, models.PermFull), authMW.AuditAction("STATE_CREATED"), stateHandler.CreateState)
				states.PUT("/:id", authMW.RequirePermission(models.SectionStates, models.PermFull), authMW.AuditAction("STATE_UPDATED"), stateHandler.UpdateState)
				states.DELETE("/:id", authMW.RequirePermission(models.SectionStates, models.PermFull), authMW.AuditAction("STATE_DELETED"), stateHandler.DeleteState)
				states.PUT("/:id/status", authMW.RequirePermission(models.SectionStates, models.PermFull), authMW.AuditAction("STATE_STATUS_UPDATED"), stateHandler.UpdateStatus)
			}

			// Borders Master
			borders := secured.Group("/borders")
			{
				borders.GET("", authMW.RequirePermission(models.SectionBorders, models.PermView), borderHandler.GetBorders)
				borders.POST("", authMW.RequirePermission(models.SectionBorders, models.PermFull), authMW.AuditAction("BORDER_CREATED"), borderHandler.CreateBorder)
				borders.PUT("/:id", authMW.RequirePermission(models.SectionBorders, models.PermFull), authMW.AuditAction("BORDER_UPDATED"), borderHandler.UpdateBorder)
				borders.DELETE("/:id", authMW.RequirePermission(models.SectionBorders, models.PermFull), authMW.AuditAction("BORDER_DELETED"), borderHandler.DeleteBorder)
			}

			// Seat Capacities Master
			capacities := secured.Group("/capacities")
			{
				capacities.GET("", authMW.RequirePermission(models.SectionCapacity, models.PermView), capacityHandler.GetCapacities)
				capacities.POST("", authMW.RequirePermission(models.SectionCapacity, models.PermFull), authMW.AuditAction("CAPACITY_CREATED"), capacityHandler.CreateCapacity)
				capacities.PUT("/:id/status", authMW.RequirePermission(models.SectionCapacity, models.PermFull), authMW.AuditAction("CAPACITY_UPDATED"), capacityHandler.UpdateStatus)
				capacities.DELETE("/:id", authMW.RequirePermission(models.SectionCapacity, models.PermFull), authMW.AuditAction("CAPACITY_DELETED"), capacityHandler.DeleteCapacity)
			}

			// Pricing Engine / Tax Rates
			tax := secured.Group("/tax")
			{
				tax.GET("/durations", authMW.RequirePermission(models.SectionTaxRates, models.PermView), taxHandler.GetTaxDurations)
				tax.GET("/rates", authMW.RequirePermission(models.SectionTaxRates, models.PermView), taxHandler.GetTaxRates)
				tax.POST("/rates", authMW.RequirePermission(models.SectionTaxRates, models.PermFull), authMW.AuditAction("TAX_RATE_SAVED"), taxHandler.SaveTaxRate)
				tax.DELETE("/rates/:id", authMW.RequirePermission(models.SectionTaxRates, models.PermFull), authMW.AuditAction("TAX_RATE_DELETED"), taxHandler.DeleteTaxRate)
			}

			// Requests Management (Dashboard also needs read access to drivers & insurance)
			requests := secured.Group("/requests")
			{
				requests.GET("/drivers", requireAnyView(authMW, models.SectionDriverRequests, models.SectionDashboard), requestHandler.GetDriverDetails)
				requests.PUT("/drivers/:id/status", authMW.RequirePermission(models.SectionDriverRequests, models.PermFull), authMW.AuditAction("DRIVER_STATUS_UPDATED"), requestHandler.UpdateDriverStatus)
				requests.DELETE("/drivers/:id", authMW.RequirePermission(models.SectionDriverRequests, models.PermFull), authMW.AuditAction("DRIVER_DELETED"), requestHandler.DeleteDriverDetail)
				requests.POST("/drivers/:id/upload-pdf", authMW.RequirePermission(models.SectionDriverRequests, models.PermFull), authMW.AuditAction("DRIVER_PDF_UPLOADED"), requestHandler.UploadDriverPDF)

				requests.GET("/insurance", requireAnyView(authMW, models.SectionInsuranceRequests, models.SectionDashboard), requestHandler.GetInsuranceRequests)
				requests.PUT("/insurance/:id/status", authMW.RequirePermission(models.SectionInsuranceRequests, models.PermFull), authMW.AuditAction("INSURANCE_STATUS_UPDATED"), requestHandler.UpdateInsuranceStatus)
				requests.DELETE("/insurance/:id", authMW.RequirePermission(models.SectionInsuranceRequests, models.PermFull), authMW.AuditAction("INSURANCE_DELETED"), requestHandler.DeleteInsuranceRequest)
				requests.POST("/insurance/:id/upload-pdf", authMW.RequirePermission(models.SectionInsuranceRequests, models.PermFull), authMW.AuditAction("INSURANCE_PDF_UPLOADED"), requestHandler.UploadInsurancePDF)
			}

			// Notifications
			notifications := secured.Group("/notifications")
			{
				notifications.GET("/presets", requireAnyView(authMW, models.SectionNotifications, models.SectionDriverRequests, models.SectionInsuranceRequests), notificationHandler.GetPresets)
				notifications.POST("/presets", authMW.RequirePermission(models.SectionNotifications, models.PermFull), authMW.AuditAction("PRESET_CREATED"), notificationHandler.CreatePreset)
				notifications.PUT("/presets/:id", authMW.RequirePermission(models.SectionNotifications, models.PermFull), authMW.AuditAction("PRESET_UPDATED"), notificationHandler.UpdatePreset)
				notifications.DELETE("/presets/:id", authMW.RequirePermission(models.SectionNotifications, models.PermFull), authMW.AuditAction("PRESET_DELETED"), notificationHandler.DeletePreset)
				notifications.POST("/send", requireAnyEdit(authMW, models.SectionNotifications, models.SectionDriverRequests, models.SectionInsuranceRequests), authMW.AuditAction("NOTIFICATION_SENT"), notificationHandler.SendNotification)
			}

			// Protected PDF serving (prevents public access & path traversal)
			secured.GET("/pdfs/:filename", func(c *gin.Context) {
				user := middleware.GetCurrentUser(c)
				name := filepath.Base(c.Param("filename"))
				if name == "." || name == "/" || !strings.HasSuffix(strings.ToLower(name), ".pdf") {
					c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid PDF filename"})
					return
				}
				allowed := user != nil && user.Role == models.AdminRoleAdmin
				if !allowed && user != nil {
					if strings.HasPrefix(name, "pdf_tax_") && user.CanView(models.SectionDriverRequests) {
						allowed = true
					} else if (strings.HasPrefix(name, "pdf_ins_") || strings.HasPrefix(name, "pdf_policy_")) && user.CanView(models.SectionInsuranceRequests) {
						allowed = true
					}
				}
				if !allowed {
					c.JSON(http.StatusForbidden, gin.H{"error": "Access denied to this PDF"})
					return
				}
				fullPath := filepath.Join("./uploads/pdfs", name)
				if _, err := os.Stat(fullPath); err != nil {
					c.JSON(http.StatusNotFound, gin.H{"error": "PDF not found"})
					return
				}
				c.Header("Content-Disposition", "inline; filename=\""+name+"\"")
				c.File(fullPath)
			})
		}
	}
}

func requireAnyView(_ *middleware.AuthMiddleware, sections ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		user := middleware.GetCurrentUser(c)
		if user == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			return
		}
		if user.Role == models.AdminRoleAdmin {
			c.Next()
			return
		}
		for _, s := range sections {
			if user.CanView(s) {
				c.Next()
				return
			}
		}
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Access locked by Administrator."})
	}
}

func requireAnyEdit(_ *middleware.AuthMiddleware, sections ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		user := middleware.GetCurrentUser(c)
		if user == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			return
		}
		if user.Role == models.AdminRoleAdmin {
			c.Next()
			return
		}
		for _, s := range sections {
			if user.CanEdit(s) {
				c.Next()
				return
			}
		}
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Read-only or no access for this action."})
	}
}
