package middleware

import (
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/utils"
	"gorm.io/gorm"
)

const ContextAdminUserKey = "adminUser"

type ipAttemptEntry struct {
	count       int
	firstFailed time.Time
	lockedUntil time.Time
}

type IPRateLimiter struct {
	mu      sync.Mutex
	entries map[string]*ipAttemptEntry
	limit   int
	window  time.Duration
	lockFor time.Duration
}

func NewIPRateLimiter(limit int, window, lockFor time.Duration) *IPRateLimiter {
	return &IPRateLimiter{
		entries: make(map[string]*ipAttemptEntry),
		limit:   limit,
		window:  window,
		lockFor: lockFor,
	}
}

func (rl *IPRateLimiter) IsLocked(ip string) (bool, time.Time) {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	e, ok := rl.entries[ip]
	if !ok {
		return false, time.Time{}
	}
	if !e.lockedUntil.IsZero() && time.Now().Before(e.lockedUntil) {
		return true, e.lockedUntil
	}
	if !e.lockedUntil.IsZero() && time.Now().After(e.lockedUntil) {
		delete(rl.entries, ip)
		return false, time.Time{}
	}
	return false, time.Time{}
}

func (rl *IPRateLimiter) RecordFailure(ip string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	now := time.Now()
	e, ok := rl.entries[ip]
	if !ok || now.Sub(e.firstFailed) > rl.window {
		e = &ipAttemptEntry{count: 1, firstFailed: now}
		rl.entries[ip] = e
		return false
	}
	e.count++
	if e.count >= rl.limit {
		e.lockedUntil = now.Add(rl.lockFor)
		return true
	}
	return false
}

func (rl *IPRateLimiter) Reset(ip string) {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	delete(rl.entries, ip)
}

type AuthMiddleware struct {
	DB        *gorm.DB
	JWTSecret string
}

func NewAuthMiddleware(db *gorm.DB, jwtSecret string) *AuthMiddleware {
	return &AuthMiddleware{
		DB:        db,
		JWTSecret: jwtSecret,
	}
}

func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Frame-Options", "DENY")
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "no-referrer")
		c.Header("X-Robots-Tag", "noindex, nofollow, noarchive")
		c.Header("Cache-Control", "no-cache, no-store, must-revalidate")
		c.Header("Pragma", "no-cache")
		c.Header("Expires", "0")
		c.Next()
	}
}

func (m *AuthMiddleware) loadUserFromCookie(c *gin.Context, cookieName, expectedStage string) (*models.AdminUser, bool) {
	token, err := c.Cookie(cookieName)
	if err != nil || token == "" {
		return nil, false
	}
	claims, err := utils.VerifySessionToken(m.JWTSecret, token, expectedStage)
	if err != nil {
		return nil, false
	}
	var user models.AdminUser
	if err := m.DB.First(&user, claims.UID).Error; err != nil {
		return nil, false
	}
	if !user.IsActive || user.TokenVersion != claims.TV {
		return nil, false
	}
	return &user, true
}

func (m *AuthMiddleware) RequireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		user, ok := m.loadUserFromCookie(c, utils.CookieSession, utils.StageFull)
		if !ok {
			utils.ClearAuthCookie(c, utils.CookieSession)
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized. Please log in."})
			return
		}
		c.Set(ContextAdminUserKey, user)
		c.Next()
	}
}

func (m *AuthMiddleware) RequirePending2FA() gin.HandlerFunc {
	return func(c *gin.Context) {
		user, ok := m.loadUserFromCookie(c, utils.CookiePending2FA, utils.StagePending2FA)
		if !ok {
			utils.ClearAuthCookie(c, utils.CookiePending2FA)
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "2FA session expired. Please log in again."})
			return
		}
		c.Set(ContextAdminUserKey, user)
		c.Next()
	}
}

func GetCurrentUser(c *gin.Context) *models.AdminUser {
	val, exists := c.Get(ContextAdminUserKey)
	if !exists {
		return nil
	}
	u, _ := val.(*models.AdminUser)
	return u
}

func (m *AuthMiddleware) RequireAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		user := GetCurrentUser(c)
		if user == nil || user.Role != models.AdminRoleAdmin {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Admin access required."})
			return
		}
		c.Next()
	}
}

func (m *AuthMiddleware) RequirePermission(section, requiredLevel string) gin.HandlerFunc {
	return func(c *gin.Context) {
		user := GetCurrentUser(c)
		if user == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			return
		}
		if user.Role == models.AdminRoleAdmin {
			c.Next()
			return
		}
		if requiredLevel == models.PermFull {
			if !user.CanEdit(section) {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Read-only or no access for this section."})
				return
			}
		} else {
			if !user.CanView(section) {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Access locked by Administrator."})
				return
			}
		}
		c.Next()
	}
}

func WriteAuditLog(db *gorm.DB, c *gin.Context, actor *models.AdminUser, action, target, details string) {
	entry := models.AdminAuditLog{
		Action:    action,
		Target:    target,
		Details:   details,
		IPAddress: utils.GetClientIP(c),
		UserAgent: truncate(c.GetHeader("User-Agent"), 290),
	}
	if actor != nil {
		id := actor.ID
		entry.ActorUserID = &id
		entry.ActorName = actor.FullName
		entry.ActorRole = actor.Role
	} else {
		entry.ActorName = "Anonymous"
		entry.ActorRole = "GUEST"
	}
	_ = db.Create(&entry).Error
}

func (m *AuthMiddleware) AuditAction(action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()
		status := c.Writer.Status()
		if status >= 200 && status < 300 {
			user := GetCurrentUser(c)
			target := c.Request.Method + " " + c.Request.URL.Path
			WriteAuditLog(m.DB, c, user, action, target, "HTTP "+http.StatusText(status))
		}
	}
}

func (m *AuthMiddleware) HasValidFullSession(c *gin.Context) bool {
	_, ok := m.loadUserFromCookie(c, utils.CookieSession, utils.StageFull)
	return ok
}

func truncate(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen]
}
