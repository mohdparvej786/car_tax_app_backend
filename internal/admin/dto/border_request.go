package dto

type CreateBorderRequest struct {
	StateID      uint   `json:"stateId" binding:"required"`
	BorderName   string `json:"borderName" binding:"required"`
	DisplayOrder int    `json:"displayOrder"`
}

type UpdateBorderRequest struct {
	BorderName   string `json:"borderName"`
	DisplayOrder int    `json:"displayOrder"`
	IsActive     bool   `json:"isActive"`
}
