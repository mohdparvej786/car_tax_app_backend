package main

import (
	"log"

	"github.com/gin-gonic/gin"

	"github.com/mps/car-tax-backend/internal/admin"
	adminHandler "github.com/mps/car-tax-backend/internal/admin/handler"
	adminRepository "github.com/mps/car-tax-backend/internal/admin/repository"
	adminService "github.com/mps/car-tax-backend/internal/admin/service"

	"github.com/mps/car-tax-backend/internal/config"
	"github.com/mps/car-tax-backend/internal/database"
	"github.com/mps/car-tax-backend/internal/handler"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/repository"
	"github.com/mps/car-tax-backend/internal/routes"
	"github.com/mps/car-tax-backend/internal/service"
)

func main() {

	cfg := config.LoadConfig()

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
	)

	if err != nil {
		log.Fatal("Database migration failed:", err)
	}

	log.Println("✅ Database Migration Completed")

	// Seed Data
	database.SeedData(database.DB)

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
	)

	borderHandler := adminHandler.NewBorderHandler(
		database.DB,
	)

	capacityHandler := adminHandler.NewCapacityHandler(
		database.DB,
	)

	taxHandler := adminHandler.NewTaxHandler(
		database.DB,
	)

	requestHandler := adminHandler.NewRequestHandler(
		driverRepository,
		insuranceRepository,
	)

	// =========================
	// GIN ROUTER
	// =========================

	router := gin.Default()

	// Admin HTML Panel

	router.Static(
		"/admin",
		"./web/admin",
	)

	// App Routes

	routes.AppRoutes(
		router,
		appConfigHandler,
		driverHandler,
		insuranceHandler,
	)

	// Admin API Routes

	admin.RegisterAdminRoutes(
		router,
		database.DB,
		stateHandler,
		appSettingHandler,
		borderHandler,
		capacityHandler,
		taxHandler,
		requestHandler,
	)

	router.GET("/", func(c *gin.Context) {

		c.JSON(200, gin.H{
			"message": "Car Tax Backend Running",
		})

	})

	log.Printf(
		"Server started on :%s",
		cfg.AppPort,
	)

	err = router.Run(
		":" + cfg.AppPort,
	)

	if err != nil {
		log.Fatal(err)
	}

}
