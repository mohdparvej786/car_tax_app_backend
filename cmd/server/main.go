package main

import (
	"log"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/mps/car-tax-backend/internal/admin"
	adminHandler "github.com/mps/car-tax-backend/internal/admin/handler"
	adminRepository "github.com/mps/car-tax-backend/internal/admin/repository"
	adminService "github.com/mps/car-tax-backend/internal/admin/service"

	"github.com/mps/car-tax-backend/internal/config"
	"github.com/mps/car-tax-backend/internal/database"
	"github.com/mps/car-tax-backend/internal/handler"
	"github.com/mps/car-tax-backend/internal/middleware"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/repository"
	"github.com/mps/car-tax-backend/internal/routes"
	"github.com/mps/car-tax-backend/internal/service"
)

func main() {

	cfg := config.LoadConfig()

	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	database.Connect(cfg)

	// Database Migration
	err := database.DB.AutoMigrate(
		&models.AppSetting{},
		&models.State{},
		&models.EntryBorder{},
		&models.SeatCapacity{},
		&models.TaxDuration{},
		&models.TaxRate{},
		&models.DriverDetail{},
		&models.InsuranceRequest{},
		&models.NotificationPreset{},
		&models.AdminUser{},
		&models.AdminAuditLog{},
	)

	if err != nil {
		log.Fatal("Database migration failed:", err)
	}

	log.Println("✅ Database Migration Completed")

	// Seed Master Data
	database.SeedData(database.DB)

	// Seed / Sync Super Admin from Oracle .env (never hardcoded!)
	database.SeedOrSyncSuperAdmin(database.DB, cfg)

	// =========================
	// APP CONFIG MODULE
	// =========================

	appConfigRepository := repository.NewAppConfigRepository(database.DB)

	appConfigService := service.NewAppConfigService(
		appConfigRepository,
	)

	appConfigHandler := handler.NewAppConfigHandler(
		appConfigService,
	)

	driverRepository := repository.NewDriverDetailRepository(database.DB)
	insuranceRepository := repository.NewInsuranceRepository(database.DB)

	driverHandler := handler.NewDriverHandler(driverRepository)
	insuranceHandler := handler.NewInsuranceHandler(insuranceRepository)

	// =========================
	// ADMIN AUTH & RBAC MODULE
	// =========================

	authMW := middleware.NewAuthMiddleware(database.DB, cfg.JWTSecret)
	authHandler := adminHandler.NewAuthHandler(database.DB, cfg.JWTSecret, cfg.DataEncryptionKey)
	employeeHandler := adminHandler.NewEmployeeHandler(database.DB, cfg.DataEncryptionKey)

	// =========================
	// ADMIN STATE MODULE
	// =========================

	stateRepository := adminRepository.NewStateRepository(
		database.DB,
	)

	stateService := adminService.NewStateService(
		stateRepository,
	)

	stateHandler := adminHandler.NewStateHandler(
		stateService,
	)

	appSettingHandler := adminHandler.NewAppSettingHandler(
		appConfigRepository,
		appConfigService,
	)

	borderHandler := adminHandler.NewBorderHandler(
		database.DB,
		appConfigService,
	)

	capacityHandler := adminHandler.NewCapacityHandler(
		database.DB,
		appConfigService,
	)

	taxHandler := adminHandler.NewTaxHandler(
		database.DB,
		appConfigService,
	)

	requestHandler := adminHandler.NewRequestHandler(
		driverRepository,
		insuranceRepository,
	)

	// =========================
	// GIN ROUTER
	// =========================

	router := gin.Default()

	// Disable caching globally for dynamic responses
	router.Use(func(c *gin.Context) {
		c.Header("Cache-Control", "no-cache, no-store, must-revalidate")
		c.Header("Pragma", "no-cache")
		c.Header("Expires", "0")
		c.Next()
	})

	// Secret Admin Console Path (configured via ADMIN_PATH env var on Oracle!)
	// Public /admin is intentionally NOT registered so it returns 404 Not Found.
	adminUI := router.Group(cfg.AdminPath)
	adminUI.Use(middleware.SecurityHeaders())
	{
		adminUI.GET("", func(c *gin.Context) {
			c.Redirect(http.StatusFound, cfg.AdminPath+"/")
		})
		adminUI.GET("/", func(c *gin.Context) {
			c.File("./web/admin/index.html")
		})
		adminUI.GET("/index.html", func(c *gin.Context) {
			c.File("./web/admin/index.html")
		})
		adminUI.GET("/login.js", func(c *gin.Context) {
			c.File("./web/admin/login.js")
		})
		adminUI.GET("/style.css", func(c *gin.Context) {
			c.File("./web/admin/style.css")
		})
		// Dashboard JS is served ONLY after valid authenticated session cookie!
		adminUI.GET("/app.js", authMW.RequireAuth(), func(c *gin.Context) {
			c.File("./web/admin/app.js")
		})
	}

	// Mobile App Routes (unchanged)
	routes.AppRoutes(
		router,
		appConfigHandler,
		driverHandler,
		insuranceHandler,
	)

	// Protected Admin API Routes
	admin.RegisterAdminRoutes(
		router,
		database.DB,
		authMW,
		authHandler,
		employeeHandler,
		stateHandler,
		appSettingHandler,
		borderHandler,
		capacityHandler,
		taxHandler,
		requestHandler,
	)

	// Official Company Website Static Assets
	router.Static("/css", "./web/website/css")
	router.Static("/js", "./web/website/js")
	router.Static("/images", "./web/website/images")
	router.StaticFile("/COMAPANYLOGO.png", "./web/website/COMAPANYLOGO.png")
	router.StaticFile("/OWNERIMAGE.jpg", "./web/website/OWNERIMAGE.jpg")
	router.StaticFile("/robots.txt", "./web/website/robots.txt")
	router.StaticFile("/sitemap.xml", "./web/website/sitemap.xml")

	// Official Company Website Pages
	router.GET("/", func(c *gin.Context) {
		c.File("./web/website/index.html")
	})
	router.StaticFile("/about", "./web/website/about.html")
	router.StaticFile("/about.html", "./web/website/about.html")
	router.StaticFile("/services", "./web/website/services.html")
	router.StaticFile("/services.html", "./web/website/services.html")
	router.StaticFile("/apps", "./web/website/apps.html")
	router.StaticFile("/apps.html", "./web/website/apps.html")
	router.StaticFile("/contact", "./web/website/contact.html")
	router.StaticFile("/contact.html", "./web/website/contact.html")
	router.StaticFile("/privacy", "./web/website/privacy.html")
	router.StaticFile("/privacy.html", "./web/website/privacy.html")
	router.StaticFile("/terms", "./web/website/terms.html")
	router.StaticFile("/terms.html", "./web/website/terms.html")

	// App Status Route
	router.GET("/status", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"message": "Car Tax Backend Running",
		})
	})

	// Never leak route existence on unknown paths
	router.NoRoute(func(c *gin.Context) {
		c.String(http.StatusNotFound, "404 page not found")
	})

	log.Printf(
		"Server started on :%s (admin console mounted on secret path)",
		cfg.AppPort,
	)

	err = router.Run(
		":" + cfg.AppPort,
	)

	if err != nil {
		log.Fatal(err)
	}

}
