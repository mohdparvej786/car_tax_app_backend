package dto

type CreateStateRequest struct {
	StateName string `json:"stateName" binding:"required"`

	DisplayOrder int `json:"displayOrder"`
}

type UpdateStateStatusRequest struct {
	IsActive bool `json:"isActive"`
}
