package config

import (
	"log"
	"strings"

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

	JWTSecret         string
	DataEncryptionKey string

	AdminPath     string
	AdminUsername string
	AdminPassword string
	AdminFullName string
	AdminEmail    string
	AdminReset2FA bool
}

func normalizeAdminPath(p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return "/admin"
	}
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	p = strings.TrimRight(p, "/")
	if p == "" {
		return "/admin"
	}
	return p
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
	jwtSecret := getEnv("JWT_SECRET", "default_secret_key")
	encKey := getEnv("DATA_ENCRYPTION_KEY", "")
	if encKey == "" {
		encKey = jwtSecret
	}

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

		JWTSecret:         jwtSecret,
		DataEncryptionKey: encKey,

		AdminPath:     normalizeAdminPath(getEnv("ADMIN_PATH", "")),
		AdminUsername: strings.TrimSpace(getEnv("ADMIN_USERNAME", "")),
		AdminPassword: getEnv("ADMIN_PASSWORD", ""),
		AdminFullName: getEnv("ADMIN_FULL_NAME", "Administrator"),
		AdminEmail:    strings.TrimSpace(getEnv("ADMIN_EMAIL", "")),
		AdminReset2FA: strings.EqualFold(strings.TrimSpace(getEnv("ADMIN_RESET_2FA", "false")), "true"),
	}

	if cfg.JWTSecret == "" {
		log.Fatal("JWT_SECRET is missing")
	}

	if cfg.AppEnv == "production" && cfg.AdminPath == "/admin" {
		log.Println("⚠️  WARNING: ADMIN_PATH is not set to a secret path; set ADMIN_PATH in Oracle .env!")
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
