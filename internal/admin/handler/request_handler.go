package handler

import (
	"fmt"
	"io"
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
	filters["sort"] = c.Query("sort")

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
	idStr := c.Param("id")
	id, _ := strconv.Atoi(idStr)

	file, err := c.FormFile("pdf")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}

	_ = os.MkdirAll("./uploads/pdfs", 0755)

	filename := fmt.Sprintf("pdf_tax_%s.pdf", idStr)
	dst := filepath.Join("./uploads/pdfs", filename)

	if err := c.SaveUploadedFile(file, dst); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	// Auto update status to SUCCESS on PDF upload
	_ = h.DriverRepo.UpdateStatus(uint(id), models.PaymentStatusSuccess)

	c.JSON(http.StatusOK, gin.H{
		"message": "Tax Receipt PDF uploaded successfully",
		"url":     "/api/v1/admin/pdfs/" + filename,
		"hasPdf":  true,
		"status":  models.PaymentStatusSuccess,
	})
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
	filters["vehicleNumber"] = c.Query("vehicleNumber")
	filters["status"] = c.Query("status")
	filters["fromDate"] = c.Query("fromDate")
	filters["toDate"] = c.Query("toDate")
	filters["sort"] = c.Query("sort")

	reqs, err := h.InsuranceRepo.GetAll(filters)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	type ResponseIns struct {
		models.InsuranceRequest
		HasPDF bool `json:"hasPdf"`
	}

	response := make([]ResponseIns, len(reqs))
	for i, r := range reqs {
		pdfPathPolicy := fmt.Sprintf("./uploads/pdfs/pdf_policy_%d.pdf", r.ID)
		pdfPathIns := fmt.Sprintf("./uploads/pdfs/pdf_ins_%d.pdf", r.ID)
		_, errPolicy := os.Stat(pdfPathPolicy)
		_, errIns := os.Stat(pdfPathIns)
		response[i] = ResponseIns{
			InsuranceRequest: r,
			HasPDF:           errPolicy == nil || errIns == nil,
		}
	}

	c.JSON(http.StatusOK, response)
}

func (h *RequestHandler) UploadInsurancePDF(c *gin.Context) {
	idStr := c.Param("id")
	id, _ := strconv.Atoi(idStr)

	file, err := c.FormFile("pdf")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}

	_ = os.MkdirAll("./uploads/pdfs", 0755)

	filenamePolicy := fmt.Sprintf("pdf_policy_%s.pdf", idStr)
	dstPolicy := filepath.Join("./uploads/pdfs", filenamePolicy)

	if err := c.SaveUploadedFile(file, dstPolicy); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	// Copy to pdf_ins_<id>.pdf for backward compatibility
	dstIns := filepath.Join("./uploads/pdfs", fmt.Sprintf("pdf_ins_%s.pdf", idStr))
	_ = copyFile(dstPolicy, dstIns)

	// Auto update status to SUCCESS on Policy PDF upload
	_ = h.InsuranceRepo.UpdateStatus(uint(id), "SUCCESS")

	c.JSON(http.StatusOK, gin.H{
		"message": "Policy PDF uploaded successfully",
		"url":     "/api/v1/admin/pdfs/" + filenamePolicy,
		"hasPdf":  true,
		"status":  "SUCCESS",
	})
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

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()

	_, err = io.Copy(out, in)
	return err
}
