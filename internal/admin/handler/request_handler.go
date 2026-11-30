package handler

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/mps/car-tax-backend/internal/models"
	"github.com/mps/car-tax-backend/internal/repository"
)

type RequestHandler struct {
	DriverRepo    *repository.DriverDetailRepository
	InsuranceRepo *repository.InsuranceRepository
}

func NewRequestHandler(dr *repository.DriverDetailRepository, ir *repository.InsuranceRepository) *RequestHandler {
	return &RequestHandler{DriverRepo: dr, InsuranceRepo: ir}
}

// Driver Details (Tax Requests)

func (h *RequestHandler) GetDriverDetails(c *gin.Context) {
	filters := make(map[string]interface{})
	filters["vehicleNumber"] = c.Query("vehicleNumber")
	filters["status"] = c.Query("status")
	filters["state"] = c.Query("state")
	filters["fromDate"] = c.Query("fromDate")
	filters["toDate"] = c.Query("toDate")

	details, err := h.DriverRepo.GetAll(filters)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Check if PDF exists for each entry
	type ResponseDetail struct {
		models.DriverDetail
		HasPDF bool `json:"hasPdf"`
	}

	response := make([]ResponseDetail, len(details))
	for i, d := range details {
		pdfPath := fmt.Sprintf("./uploads/pdfs/pdf_tax_%d.pdf", d.ID)
		_, err := os.Stat(pdfPath)
		response[i] = ResponseDetail{
			DriverDetail: d,
			HasPDF:       err == nil,
		}
	}

	c.JSON(http.StatusOK, response)
}

func (h *RequestHandler) UploadDriverPDF(c *gin.Context) {
	id := c.Param("id")
	file, err := c.FormFile("pdf")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}

	filename := fmt.Sprintf("pdf_tax_%s.pdf", id)
	dst := filepath.Join("./uploads/pdfs", filename)

	if err := c.SaveUploadedFile(file, dst); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "File uploaded", "url": "/api/v1/admin/pdfs/" + filename})
}

func (h *RequestHandler) UpdateDriverStatus(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req struct {
		Status models.PaymentStatus `json:"status"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.DriverRepo.UpdateStatus(uint(id), req.Status); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "status updated"})
}

func (h *RequestHandler) DeleteDriverDetail(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.DriverRepo.Delete(uint(id)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

// Insurance Requests

func (h *RequestHandler) GetInsuranceRequests(c *gin.Context) {
	filters := make(map[string]interface{})
	filters["sort"] = c.Query("sort")

	reqs, err := h.InsuranceRepo.GetAll(filters)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Check if PDF exists
	type ResponseIns struct {
		models.InsuranceRequest
		HasPDF bool `json:"hasPdf"`
	}

	response := make([]ResponseIns, len(reqs))
	for i, r := range reqs {
		pdfPath := fmt.Sprintf("./uploads/pdfs/pdf_ins_%d.pdf", r.ID)
		_, err := os.Stat(pdfPath)
		response[i] = ResponseIns{
			InsuranceRequest: r,
			HasPDF:           err == nil,
		}
	}

	c.JSON(http.StatusOK, response)
}

func (h *RequestHandler) UploadInsurancePDF(c *gin.Context) {
	id := c.Param("id")
	file, err := c.FormFile("pdf")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}

	filename := fmt.Sprintf("pdf_ins_%s.pdf", id)
	dst := filepath.Join("./uploads/pdfs", filename)

	if err := c.SaveUploadedFile(file, dst); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "File uploaded", "url": "/api/v1/admin/pdfs/" + filename})
}

func (h *RequestHandler) UpdateInsuranceStatus(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req struct {
		Status string `json:"status"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.InsuranceRepo.UpdateStatus(uint(id), req.Status); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "status updated"})
}

func (h *RequestHandler) DeleteInsuranceRequest(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.InsuranceRepo.Delete(uint(id)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}
