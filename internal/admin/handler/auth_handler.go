package handler

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/middleware"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/utils"
	"gorm.io/gorm"
)

const (
	maxAccountFailures = 5
	accountLockWindow  = 15 * time.Minute
	totpIssuer         = "ParvejGroup CarTax"
)

type AuthHandler struct {
	DB        *gorm.DB
	JWTSecret string
	EncKey    string
	IPLimiter *middleware.IPRateLimiter
}

func NewAuthHandler(db *gorm.DB, jwtSecret, encKey string) *AuthHandler {
	return &AuthHandler{
		DB:        db,
		JWTSecret: jwtSecret,
		EncKey:    encKey,
		IPLimiter: middleware.NewIPRateLimiter(12, 15*time.Minute, 15*time.Minute),
	}
}

func (h *AuthHandler) findUserByIdentifier(identifier string) (*models.AdminUser, error) {
	raw := strings.TrimSpace(identifier)
	lower := strings.ToLower(raw)
	digits := utils.OnlyDigits(raw)

	var user models.AdminUser
	err := h.DB.Where("LOWER(username) = ?", lower).First(&user).Error
	if err == nil {
		return &user, nil
	}
	if len(digits) >= 10 {
		err = h.DB.Where("mobile = ?", digits).First(&user).Error
		if err == nil {
			return &user, nil
		}
		// Fallback for last 10 digits if user typed +91
		if len(digits) > 10 {
			last10 := digits[len(digits)-10:]
			err = h.DB.Where("mobile = ?", last10).First(&user).Error
			if err == nil {
				return &user, nil
			}
		}
	}
	return nil, err
}

func (h *AuthHandler) recordFailure(c *gin.Context, user *models.AdminUser, ip, reason, target string) {
	h.IPLimiter.RecordFailure(ip)
	if user == nil {
		middleware.WriteAuditLog(h.DB, c, nil, "LOGIN_FAILED", target, reason)
		return
	}
	fails := user.FailedAttempts + 1
	updates := map[string]interface{}{"failed_attempts": fails}
	action := "LOGIN_FAILED"
	if fails >= maxAccountFailures {
		lockUntil := time.Now().Add(accountLockWindow)
		updates["locked_until"] = &lockUntil
		action = "LOGIN_LOCKED"
	}
	_ = h.DB.Model(user).Updates(updates).Error
	middleware.WriteAuditLog(h.DB, c, user, action, target, reason)
}

func (h *AuthHandler) issueFullSession(c *gin.Context, user *models.AdminUser) error {
	tok, err := utils.CreateSessionToken(h.JWTSecret, user.ID, user.TokenVersion, utils.StageFull, utils.FullSessionTTL)
	if err != nil {
		return err
	}
	now := time.Now()
	ip := utils.GetClientIP(c)
	_ = h.DB.Model(user).Updates(map[string]interface{}{
		"failed_attempts": 0,
		"locked_until":    nil,
		"last_login_at":   &now,
		"last_login_ip":   ip,
	}).Error
	user.LastLoginAt = &now
	user.LastLoginIP = ip
	user.FailedAttempts = 0
	user.LockedUntil = nil

	utils.ClearAuthCookie(c, utils.CookiePending2FA)
	utils.SetAuthCookie(c, utils.CookieSession, tok, int(utils.FullSessionTTL.Seconds()))
	return nil
}

func (h *AuthHandler) issuePending2FA(c *gin.Context, user *models.AdminUser) error {
	tok, err := utils.CreateSessionToken(h.JWTSecret, user.ID, user.TokenVersion, utils.StagePending2FA, utils.Pending2FATTL)
	if err != nil {
		return err
	}
	utils.ClearAuthCookie(c, utils.CookieSession)
	utils.SetAuthCookie(c, utils.CookiePending2FA, tok, int(utils.Pending2FATTL.Seconds()))
	return nil
}

func (h *AuthHandler) Login(c *gin.Context) {
	ip := utils.GetClientIP(c)
	if locked, until := h.IPLimiter.IsLocked(ip); locked {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"error":       "Too many failed attempts from this IP. Try again later.",
			"lockedUntil": until,
		})
		return
	}

	var req struct {
		Identifier string `json:"identifier"`
		Password   string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Identifier) == "" || req.Password == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Username/Mobile and password are required."})
		return
	}

	user, err := h.findUserByIdentifier(req.Identifier)
	if err != nil {
		h.recordFailure(c, nil, ip, "Unknown username/mobile", req.Identifier)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials."})
		return
	}

	if user.LockedUntil != nil && time.Now().Before(*user.LockedUntil) {
		middleware.WriteAuditLog(h.DB, c, user, "LOGIN_BLOCKED_LOCKOUT", req.Identifier, "Account temporarily locked")
		c.JSON(http.StatusTooManyRequests, gin.H{
			"error":       "Account temporarily locked due to failed attempts. Try again later.",
			"lockedUntil": user.LockedUntil,
		})
		return
	}

	if !user.IsActive {
		middleware.WriteAuditLog(h.DB, c, user, "LOGIN_FAILED", req.Identifier, "Account disabled")
		c.JSON(http.StatusForbidden, gin.H{"error": "Your account has been disabled by Administrator."})
		return
	}

	if !utils.CheckPassword(user.PasswordHash, req.Password) {
		h.recordFailure(c, user, ip, "Wrong password", req.Identifier)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials."})
		return
	}

	// Password verified — check 2FA state
	if user.Require2FA && !user.TOTPEnabled {
		if err := h.issuePending2FA(c, user); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Session error"})
			return
		}
		_ = h.DB.Model(user).Updates(map[string]interface{}{"failed_attempts": 0, "locked_until": nil}).Error
		c.JSON(http.StatusOK, gin.H{
			"status": "2fa_setup_required",
			"user":   gin.H{"fullName": user.FullName, "role": user.Role},
		})
		return
	}

	if user.TOTPEnabled {
		if err := h.issuePending2FA(c, user); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Session error"})
			return
		}
		_ = h.DB.Model(user).Updates(map[string]interface{}{"failed_attempts": 0, "locked_until": nil}).Error
		c.JSON(http.StatusOK, gin.H{
			"status": "2fa_required",
			"user":   gin.H{"fullName": user.FullName, "role": user.Role},
		})
		return
	}

	h.IPLimiter.Reset(ip)
	if err := h.issueFullSession(c, user); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Session error"})
		return
	}
	middleware.WriteAuditLog(h.DB, c, user, "LOGIN_SUCCESS", req.Identifier, "Password login (no 2FA)")
	c.JSON(http.StatusOK, gin.H{"status": "ok", "user": user.ToDTO()})
}

func (h *AuthHandler) Setup2FA(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	if user.TOTPEnabled {
		c.JSON(http.StatusBadRequest, gin.H{"error": "2FA is already enabled on this account."})
		return
	}

	secret, err := utils.GenerateTOTPSecret()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate 2FA secret."})
		return
	}
	encSecret, err := utils.EncryptString(h.EncKey, secret)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt 2FA secret."})
		return
	}

	recoveryPlain, recoveryHashesJSON, err := utils.GenerateRecoveryCodes(8)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate recovery codes."})
		return
	}

	account := user.FullName
	if user.Username != nil && *user.Username != "" {
		account = *user.Username
	} else if user.Mobile != nil && *user.Mobile != "" {
		account = *user.Mobile
	}

	uri := utils.BuildOTPAuthURI(totpIssuer, account, secret)
	qrDataURI, err := utils.GenerateQRCodePNGDataURI(uri)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate QR code."})
		return
	}

	if err := h.DB.Model(user).Updates(map[string]interface{}{
		"totp_secret_enc":     encSecret,
		"totp_enabled":        false,
		"recovery_codes_json": recoveryHashesJSON,
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save 2FA setup."})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"issuer":        totpIssuer,
		"account":       account,
		"secret":        secret,
		"qrCodeDataUri": qrDataURI,
		"recoveryCodes": recoveryPlain,
	})
}

func (h *AuthHandler) Enable2FA(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	if user.TOTPEnabled {
		c.JSON(http.StatusBadRequest, gin.H{"error": "2FA is already enabled."})
		return
	}
	if user.TOTPSecretEnc == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Run 2FA setup first."})
		return
	}

	var req struct {
		Code string `json:"code"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}

	secret, err := utils.DecryptString(h.EncKey, user.TOTPSecretEnc)
	if err != nil || !utils.VerifyTOTP(secret, req.Code) {
		middleware.WriteAuditLog(h.DB, c, user, "2FA_SETUP_FAILED", "2FA Enable", "Invalid 6-digit code")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid 6-digit Authenticator code. Please check phone time and try again."})
		return
	}

	if err := h.DB.Model(user).Update("totp_enabled", true).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to activate 2FA."})
		return
	}
	user.TOTPEnabled = true

	ip := utils.GetClientIP(c)
	h.IPLimiter.Reset(ip)
	if err := h.issueFullSession(c, user); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Session error"})
		return
	}
	middleware.WriteAuditLog(h.DB, c, user, "2FA_ENABLED", "Google Authenticator", "2FA activated & logged in")
	c.JSON(http.StatusOK, gin.H{"status": "ok", "user": user.ToDTO()})
}

func (h *AuthHandler) Verify2FA(c *gin.Context) {
	ip := utils.GetClientIP(c)
	if locked, until := h.IPLimiter.IsLocked(ip); locked {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"error":       "Too many failed attempts. Try again later.",
			"lockedUntil": until,
		})
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	if user.LockedUntil != nil && time.Now().Before(*user.LockedUntil) {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"error":       "Account temporarily locked. Try again later.",
			"lockedUntil": user.LockedUntil,
		})
		return
	}

	var req struct {
		Code string `json:"code"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Code) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "6-digit Authenticator code or Recovery Code is required."})
		return
	}

	secret, err := utils.DecryptString(h.EncKey, user.TOTPSecretEnc)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "2FA verification error."})
		return
	}

	usedRecovery := false
	matched := utils.VerifyTOTP(secret, req.Code)
	if !matched {
		ok, updatedJSON := utils.ConsumeRecoveryCode(user.RecoveryCodesJSON, req.Code)
		if ok {
			matched = true
			usedRecovery = true
			_ = h.DB.Model(user).Update("recovery_codes_json", updatedJSON).Error
		}
	}

	if !matched {
		h.recordFailure(c, user, ip, "Invalid 2FA/recovery code", "2FA Verify")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid Authenticator or Recovery Code."})
		return
	}

	h.IPLimiter.Reset(ip)
	if err := h.issueFullSession(c, user); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Session error"})
		return
	}

	if usedRecovery {
		middleware.WriteAuditLog(h.DB, c, user, "LOGIN_RECOVERY_CODE", "2FA Recovery", "Logged in with backup recovery code")
	} else {
		middleware.WriteAuditLog(h.DB, c, user, "LOGIN_SUCCESS", "Google Authenticator", "2FA verified login")
	}

	c.JSON(http.StatusOK, gin.H{
		"status":       "ok",
		"usedRecovery": usedRecovery,
		"user":         user.ToDTO(),
	})
}

func (h *AuthHandler) Logout(c *gin.Context) {
	if tok, err := c.Cookie(utils.CookieSession); err == nil && tok != "" {
		if claims, err := utils.VerifySessionToken(h.JWTSecret, tok, utils.StageFull); err == nil {
			var user models.AdminUser
			if err := h.DB.First(&user, claims.UID).Error; err == nil {
				middleware.WriteAuditLog(h.DB, c, &user, "LOGOUT", "Session", "User logged out")
			}
		}
	}
	utils.ClearAuthCookie(c, utils.CookieSession)
	utils.ClearAuthCookie(c, utils.CookiePending2FA)
	c.JSON(http.StatusOK, gin.H{"message": "Logged out"})
}

func (h *AuthHandler) Me(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	c.JSON(http.StatusOK, user.ToDTO())
}

func (h *AuthHandler) ChangeOwnPassword(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	if user.Role == models.AdminRoleAdmin {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Admin username & password are managed via Oracle .env (ADMIN_USERNAME / ADMIN_PASSWORD) so they always stay in sync."})
		return
	}
	var req struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request"})
		return
	}
	if len(req.NewPassword) < 8 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "New password must be at least 8 characters."})
		return
	}
	if !utils.CheckPassword(user.PasswordHash, req.CurrentPassword) {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Current password is incorrect."})
		return
	}
	hash, err := utils.HashPassword(req.NewPassword)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update password."})
		return
	}
	newTV := user.TokenVersion + 1
	_ = h.DB.Model(user).Updates(map[string]interface{}{
		"password_hash": hash,
		"token_version": newTV,
	}).Error
	user.TokenVersion = newTV
	_ = h.issueFullSession(c, user)
	middleware.WriteAuditLog(h.DB, c, user, "PASSWORD_CHANGED", "Self", "Employee changed own password")
	c.JSON(http.StatusOK, gin.H{"message": "Password updated successfully."})
}
