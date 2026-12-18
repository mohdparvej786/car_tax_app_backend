package database

import (
	"errors"
	"log"
	"strings"

	"github.com/mps/car-tax-backend/internal/config"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/utils"
	"gorm.io/gorm"
)

func SeedOrSyncSuperAdmin(db *gorm.DB, cfg *config.Config) {
	username := strings.ToLower(strings.TrimSpace(cfg.AdminUsername))
	password := cfg.AdminPassword

	var admin models.AdminUser
	err := db.Where("role = ?", models.AdminRoleAdmin).Order("id ASC").First(&admin).Error

	if errors.Is(err, gorm.ErrRecordNotFound) {
		if username == "" || password == "" {
			log.Println("⚠️  No ADMIN user found in DB. Set ADMIN_USERNAME and ADMIN_PASSWORD in Oracle .env to initialize Super Admin.")
			return
		}
		hash, hashErr := utils.HashPassword(password)
		if hashErr != nil {
			log.Fatalf("Failed to hash ADMIN_PASSWORD: %v", hashErr)
		}
		u := username
		newAdmin := models.AdminUser{
			Role:         models.AdminRoleAdmin,
			Username:     &u,
			FullName:     cfg.AdminFullName,
			Email:        cfg.AdminEmail,
			PasswordHash: hash,
			IsActive:     true,
			Require2FA:   true,
			TOTPEnabled:  false,
			TokenVersion: 1,
		}
		newAdmin.SetPermissions(models.FullPermissions())
		if createErr := db.Create(&newAdmin).Error; createErr != nil {
			log.Fatalf("Failed to seed Super Admin: %v", createErr)
		}
		log.Println("✅ Super Admin initialized from environment variables (2FA setup required on first login)")
		return
	}

	if err != nil {
		log.Printf("⚠️  Failed to query Super Admin: %v", err)
		return
	}

	updates := map[string]interface{}{}
	invalidateSessions := false

	if username != "" && (admin.Username == nil || *admin.Username != username) {
		updates["username"] = username
		invalidateSessions = true
	}

	if password != "" && !utils.CheckPassword(admin.PasswordHash, password) {
		hash, hashErr := utils.HashPassword(password)
		if hashErr != nil {
			log.Fatalf("Failed to hash updated ADMIN_PASSWORD: %v", hashErr)
		}
		updates["password_hash"] = hash
		updates["failed_attempts"] = 0
		updates["locked_until"] = nil
		invalidateSessions = true
	}

	if cfg.AdminFullName != "" && admin.FullName != cfg.AdminFullName {
		updates["full_name"] = cfg.AdminFullName
	}

	if cfg.AdminEmail != "" && admin.Email != cfg.AdminEmail {
		updates["email"] = cfg.AdminEmail
	}

	if !admin.IsActive {
		updates["is_active"] = true
	}

	if !admin.Require2FA {
		updates["require_2fa"] = true
	}

	if cfg.AdminReset2FA {
		updates["totp_enabled"] = false
		updates["totp_secret_enc"] = ""
		updates["recovery_codes_json"] = ""
		invalidateSessions = true
		log.Println("⚠️  ADMIN_RESET_2FA=true applied: Super Admin 2FA cleared. Unset ADMIN_RESET_2FA in .env after re-enrolling!")
	}

	if invalidateSessions {
		updates["token_version"] = admin.TokenVersion + 1
	}

	if len(updates) > 0 {
		if upErr := db.Model(&admin).Updates(updates).Error; upErr != nil {
			log.Printf("⚠️  Failed to sync Super Admin from env: %v", upErr)
			return
		}
		log.Println("✅ Super Admin synced from environment variables (existing 2FA preserved unless ADMIN_RESET_2FA=true)")
	}
}
