package models

import "time"

type AdminAuditLog struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	ActorUserID *uint     `gorm:"index" json:"actorUserId,omitempty"`
	ActorName   string    `gorm:"type:varchar(150)" json:"actorName"`
	ActorRole   string    `gorm:"type:varchar(30)" json:"actorRole"`
	Action      string    `gorm:"type:varchar(80);index" json:"action"`
	Target      string    `gorm:"type:varchar(200)" json:"target"`
	Details     string    `gorm:"type:text" json:"details"`
	IPAddress   string    `gorm:"type:varchar(64)" json:"ipAddress"`
	UserAgent   string    `gorm:"type:varchar(300)" json:"userAgent"`
	CreatedAt   time.Time `gorm:"index" json:"createdAt"`
}
