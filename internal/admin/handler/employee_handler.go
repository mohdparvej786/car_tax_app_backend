package handler

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/middleware"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/utils"
	"gorm.io/gorm"
)

type EmployeeHandler struct {
	DB     *gorm.DB
	EncKey string
}

func NewEmployeeHandler(db *gorm.DB, encKey string) *EmployeeHandler {
	return &EmployeeHandler{
		DB:     db,
		EncKey: encKey,
	}
}

func (h *EmployeeHandler) ListEmployees(c *gin.Context) {
	var users []models.AdminUser
	if err := h.DB.Where("role = ?", models.AdminRoleEmployee).Order("id DESC").Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	dtos := make([]models.AdminUserDTO, len(users))
	for i := range users {
		dtos[i] = users[i].ToDTO()
	}
	c.JSON(http.StatusOK, dtos)
}

func (h *EmployeeHandler) CreateEmployee(c *gin.Context) {
	actor := middleware.GetCurrentUser(c)
	var req struct {
		FullName      string                  `json:"fullName"`
		Age           int                     `json:"age"`
		Mobile        string                  `json:"mobile"`
		Email         string                  `json:"email"`
		Address       string                  `json:"address"`
		AadhaarNumber string                  `json:"aadhaarNumber"`
		Password      string                  `json:"password"`
		IsActive      *bool                   `json:"isActive"`
		Require2FA    bool                    `json:"require2fa"`
		Permissions   models.AdminPermissions `json:"permissions"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload."})
		return
	}

	fullName := strings.TrimSpace(req.FullName)
	mobile := utils.OnlyDigits(req.Mobile)
	if len(mobile) > 10 && strings.HasPrefix(mobile, "91") {
		mobile = mobile[2:]
	}
	aadhaar := utils.OnlyDigits(req.AadhaarNumber)

	if fullName == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Full name is required."})
		return
	}
	if req.Age < 18 || req.Age > 100 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Age must be between 18 and 100."})
		return
	}
	if len(mobile) != 10 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Mobile number must be exactly 10 digits."})
		return
	}
	if len(aadhaar) != 12 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Aadhaar number must be exactly 12 digits."})
		return
	}
	if len(req.Password) < 8 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password must be at least 8 characters."})
		return
	}

	// Duplicate checks
	var existing int64
	h.DB.Model(&models.AdminUser{}).Where("mobile = ?", mobile).Count(&existing)
	if existing > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "An employee with this mobile number already exists."})
		return
	}
	aadhaarHash := utils.SHA256Hex("aadhaar:" + aadhaar)
	h.DB.Model(&models.AdminUser{}).Where("aadhaar_hash = ?", aadhaarHash).Count(&existing)
	if existing > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "An employee with this Aadhaar number already exists."})
		return
	}

	passHash, err := utils.HashPassword(req.Password)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to hash password."})
		return
	}
	aadhaarEnc, err := utils.EncryptString(h.EncKey, aadhaar)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt Aadhaar."})
		return
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	emp := models.AdminUser{
		Role:         models.AdminRoleEmployee,
		FullName:     fullName,
		Age:          req.Age,
		Mobile:       &mobile,
		Email:        strings.TrimSpace(req.Email),
		Address:      strings.TrimSpace(req.Address),
		AadhaarEnc:   aadhaarEnc,
		AadhaarHash:  &aadhaarHash,
		AadhaarLast4: aadhaar[8:],
		PasswordHash: passHash,
		IsActive:     isActive,
		Require2FA:   req.Require2FA,
		TokenVersion: 1,
	}
	emp.SetPermissions(req.Permissions)

	if err := h.DB.Create(&emp).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	middleware.WriteAuditLog(h.DB, c, actor, "EMPLOYEE_CREATED", fmt.Sprintf("EMP #%d (%s)", emp.ID, emp.FullName), "Mobile: "+mobile)
	c.JSON(http.StatusCreated, emp.ToDTO())
}

func (h *EmployeeHandler) UpdateEmployee(c *gin.Context) {
	actor := middleware.GetCurrentUser(c)
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid employee ID."})
		return
	}

	var emp models.AdminUser
	if err := h.DB.First(&emp, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Employee not found."})
		return
	}
	if emp.Role == models.AdminRoleAdmin {
		c.JSON(http.StatusForbidden, gin.H{"error": "Super Admin account cannot be edited from Employees panel. Use Oracle .env."})
		return
	}

	var req struct {
		FullName      *string                  `json:"fullName"`
		Age           *int                     `json:"age"`
		Mobile        *string                  `json:"mobile"`
		Email         *string                  `json:"email"`
		Address       *string                  `json:"address"`
		AadhaarNumber *string                  `json:"aadhaarNumber"`
		Password      *string                  `json:"password"`
		IsActive      *bool                    `json:"isActive"`
		Require2FA    *bool                    `json:"require2fa"`
		Permissions   *models.AdminPermissions `json:"permissions"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload."})
		return
	}

	updates := map[string]interface{}{}
	bumpToken := false
	details := []string{}

	if req.FullName != nil {
		name := strings.TrimSpace(*req.FullName)
		if name == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Full name cannot be empty."})
			return
		}
		updates["full_name"] = name
	}
	if req.Age != nil {
		if *req.Age < 18 || *req.Age > 100 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Age must be between 18 and 100."})
			return
		}
		updates["age"] = *req.Age
	}
	if req.Mobile != nil {
		mobile := utils.OnlyDigits(*req.Mobile)
		if len(mobile) > 10 && strings.HasPrefix(mobile, "91") {
			mobile = mobile[2:]
		}
		if len(mobile) != 10 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Mobile number must be exactly 10 digits."})
			return
		}
		var cnt int64
		h.DB.Model(&models.AdminUser{}).Where("mobile = ? AND id != ?", mobile, emp.ID).Count(&cnt)
		if cnt > 0 {
			c.JSON(http.StatusConflict, gin.H{"error": "Mobile number already in use."})
			return
		}
		updates["mobile"] = mobile
		bumpToken = true
		details = append(details, "mobile updated")
	}
	if req.Email != nil {
		updates["email"] = strings.TrimSpace(*req.Email)
	}
	if req.Address != nil {
		updates["address"] = strings.TrimSpace(*req.Address)
	}
	if req.AadhaarNumber != nil && strings.TrimSpace(*req.AadhaarNumber) != "" {
		aadhaar := utils.OnlyDigits(*req.AadhaarNumber)
		if len(aadhaar) != 12 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Aadhaar number must be exactly 12 digits."})
			return
		}
		aadhaarHash := utils.SHA256Hex("aadhaar:" + aadhaar)
		var cnt int64
		h.DB.Model(&models.AdminUser{}).Where("aadhaar_hash = ? AND id != ?", aadhaarHash, emp.ID).Count(&cnt)
		if cnt > 0 {
			c.JSON(http.StatusConflict, gin.H{"error": "Aadhaar number already in use."})
			return
		}
		enc, err := utils.EncryptString(h.EncKey, aadhaar)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to encrypt Aadhaar."})
			return
		}
		updates["aadhaar_enc"] = enc
		updates["aadhaar_hash"] = aadhaarHash
		updates["aadhaar_last4"] = aadhaar[8:]
		details = append(details, "aadhaar updated")
	}
	if req.Password != nil && *req.Password != "" {
		if len(*req.Password) < 8 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Password must be at least 8 characters."})
			return
		}
		hash, err := utils.HashPassword(*req.Password)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to hash password."})
			return
		}
		updates["password_hash"] = hash
		updates["failed_attempts"] = 0
		updates["locked_until"] = nil
		bumpToken = true
		details = append(details, "password reset")
	}
	if req.IsActive != nil {
		updates["is_active"] = *req.IsActive
		if !*req.IsActive {
			bumpToken = true
			details = append(details, "blocked")
		} else {
			updates["failed_attempts"] = 0
			updates["locked_until"] = nil
			details = append(details, "activated")
		}
	}
	if req.Require2FA != nil {
		updates["require_2fa"] = *req.Require2FA
		details = append(details, fmt.Sprintf("require2fa=%v", *req.Require2FA))
	}
	if req.Permissions != nil {
		tmp := models.AdminUser{}
		tmp.SetPermissions(*req.Permissions)
		updates["permissions_json"] = tmp.PermissionsJSON
		details = append(details, "permissions updated")
	}

	if bumpToken {
		updates["token_version"] = emp.TokenVersion + 1
	}

	if len(updates) > 0 {
		if err := h.DB.Model(&emp).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	_ = h.DB.First(&emp, emp.ID).Error
	middleware.WriteAuditLog(h.DB, c, actor, "EMPLOYEE_UPDATED", fmt.Sprintf("EMP #%d (%s)", emp.ID, emp.FullName), strings.Join(details, ", "))
	c.JSON(http.StatusOK, emp.ToDTO())
}

func (h *EmployeeHandler) RevealAadhaar(c *gin.Context) {
	actor := middleware.GetCurrentUser(c)
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid employee ID."})
		return
	}
	var emp models.AdminUser
	if err := h.DB.First(&emp, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Employee not found."})
		return
	}
	plain, err := utils.DecryptString(h.EncKey, emp.AadhaarEnc)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to decrypt Aadhaar."})
		return
	}
	middleware.WriteAuditLog(h.DB, c, actor, "AADHAAR_VIEWED", fmt.Sprintf("EMP #%d (%s)", emp.ID, emp.FullName), "Admin revealed full Aadhaar")
	c.JSON(http.StatusOK, gin.H{"aadhaarNumber": plain})
}

func (h *EmployeeHandler) ResetEmployee2FA(c *gin.Context) {
	actor := middleware.GetCurrentUser(c)
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid employee ID."})
		return
	}
	var emp models.AdminUser
	if err := h.DB.First(&emp, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Employee not found."})
		return
	}
	if emp.Role == models.AdminRoleAdmin {
		c.JSON(http.StatusForbidden, gin.H{"error": "Use ADMIN_RESET_2FA=true in Oracle .env to reset Super Admin 2FA."})
		return
	}
	_ = h.DB.Model(&emp).Updates(map[string]interface{}{
		"totp_enabled":        false,
		"totp_secret_enc":     "",
		"recovery_codes_json": "",
		"token_version":       emp.TokenVersion + 1,
	}).Error
	middleware.WriteAuditLog(h.DB, c, actor, "EMPLOYEE_2FA_RESET", fmt.Sprintf("EMP #%d (%s)", emp.ID, emp.FullName), "2FA cleared & sessions revoked")
	c.JSON(http.StatusOK, gin.H{"message": "Employee 2FA reset successfully."})
}

func (h *EmployeeHandler) DeleteEmployee(c *gin.Context) {
	actor := middleware.GetCurrentUser(c)
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid employee ID."})
		return
	}
	var emp models.AdminUser
	if err := h.DB.First(&emp, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Employee not found."})
		return
	}
	if emp.Role == models.AdminRoleAdmin {
		c.JSON(http.StatusForbidden, gin.H{"error": "Super Admin cannot be deleted."})
		return
	}
	if err := h.DB.Delete(&emp).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	middleware.WriteAuditLog(h.DB, c, actor, "EMPLOYEE_DELETED", fmt.Sprintf("EMP #%d (%s)", emp.ID, emp.FullName), "Account removed")
	c.JSON(http.StatusOK, gin.H{"message": "Employee deleted."})
}

func (h *EmployeeHandler) ListAuditLogs(c *gin.Context) {
	limit := 200
	if l, err := strconv.Atoi(c.Query("limit")); err == nil && l > 0 && l <= 500 {
		limit = l
	}
	query := h.DB.Model(&models.AdminAuditLog{})
	if action := strings.TrimSpace(c.Query("action")); action != "" && action != "ALL" {
		query = query.Where("action = ?", action)
	}
	if q := strings.TrimSpace(c.Query("search")); q != "" {
		like := "%" + q + "%"
		query = query.Where("actor_name ILIKE ? OR target ILIKE ? OR details ILIKE ? OR ip_address ILIKE ?", like, like, like, like)
	}
	var logs []models.AdminAuditLog
	if err := query.Order("id DESC").Limit(limit).Find(&logs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, logs)
}
