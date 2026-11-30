package config

import (
	"log"

	"github.com/joho/godotenv"
	"github.com/spf13/viper"
)

type Config struct {
	AppName string
	AppEnv  string
	AppPort string

	DatabaseURL string
	DBHost      string
	DBPort      string
	DBUser      string
	DBPassword  string
	DBName      string
	DBSSLMode   string

	JWTSecret string
}

func LoadConfig() *Config {

	// .env file load
	if err := godotenv.Load(); err != nil {
		log.Println("Note: .env file not found or not loaded:", err)
	}

	// Viper config file setup
	viper.SetConfigFile(".env")
	viper.AutomaticEnv()

	if err := viper.ReadInConfig(); err != nil {
		log.Println("Note: viper config file error:", err)
	}

	// Support Render's PORT environment variable
	port := getEnv("PORT", getEnv("APP_PORT", "8080"))

	cfg := &Config{
		AppName: getEnv("APP_NAME", "Car Tax Backend"),
		AppEnv:  getEnv("APP_ENV", "development"),
		AppPort: port,

		DatabaseURL: getEnv("DATABASE_URL", ""),
		DBHost:      getEnv("DB_HOST", "localhost"),
		DBPort:      getEnv("DB_PORT", "5432"),
		DBUser:      getEnv("DB_USER", "postgres"),
		DBPassword:  getEnv("DB_PASSWORD", ""),
		DBName:      getEnv("DB_NAME", "car_tax_app"),
		DBSSLMode:   getEnv("DB_SSLMODE", "disable"),

		JWTSecret: getEnv("JWT_SECRET", "default_secret_key"),
	}

	if cfg.JWTSecret == "" {
		log.Fatal("JWT_SECRET is missing")
	}

	log.Println("APP_PORT =", cfg.AppPort)
	if cfg.DatabaseURL != "" {
		log.Println("Connecting using DATABASE_URL")
	} else {
		log.Println("DB_HOST =", cfg.DBHost)
		log.Println("DB_USER =", cfg.DBUser)
		log.Println("DB_NAME =", cfg.DBName)
	}

	return cfg
}

func getEnv(key, defaultValue string) string {

	if viper.IsSet(key) {
		return viper.GetString(key)
	}

	return defaultValue
}
