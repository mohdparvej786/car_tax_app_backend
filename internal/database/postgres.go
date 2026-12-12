package database

import (
	"database/sql"
	"fmt"
	"log"
	"time"

	"github.com/mps/car-tax-backend/internal/config"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var DB *gorm.DB

func Connect(cfg *config.Config) {

	var dsn string

	if cfg.DatabaseURL != "" {
		dsn = cfg.DatabaseURL
	} else {
		dsn = fmt.Sprintf(
			"host=%s port=%s user=%s dbname=%s sslmode=%s",
			cfg.DBHost,
			cfg.DBPort,
			cfg.DBUser,
			cfg.DBName,
			cfg.DBSSLMode,
		)

		if cfg.DBPassword != "" {
			dsn = fmt.Sprintf(
				"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
				cfg.DBHost,
				cfg.DBPort,
				cfg.DBUser,
				cfg.DBPassword,
				cfg.DBName,
				cfg.DBSSLMode,
			)
		}
	}

	//
	log.Println("DEBUG DB CONFIG:")
	log.Println("Host:", cfg.DBHost)
	log.Println("Port:", cfg.DBPort)
	log.Println("User:", cfg.DBUser)
	log.Println("Name:", cfg.DBName)

	log.Println("DSN:", dsn)
	//

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatal("Database connection failed: ", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		log.Fatal(err)
	}

	configureConnectionPool(sqlDB)

	DB = db

	log.Println("✅ PostgreSQL Connected Successfully")
}

func configureConnectionPool(db *sql.DB) {

	db.SetMaxOpenConns(50)
	db.SetMaxIdleConns(25)

	db.SetConnMaxLifetime(30 * time.Minute)
	db.SetConnMaxIdleTime(15 * time.Minute)

	err := db.Ping()
	if err != nil {
		log.Fatal("Database Ping Failed:", err)
	}
}
