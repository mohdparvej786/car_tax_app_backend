package service

import (
	"sync"
	"time"

	"github.com/mps/car-tax-backend/internal/repository"
)

type AppConfigService struct {
	Repo *repository.AppConfigRepository

	cacheMutex  sync.RWMutex
	cachedResp  *AppConfigResponse
	lastFetched time.Time
}

func NewAppConfigService(
	repo *repository.AppConfigRepository,
) *AppConfigService {

	return &AppConfigService{
		Repo: repo,
	}
}

func (s *AppConfigService) InvalidateCache() {
	s.cacheMutex.Lock()
	defer s.cacheMutex.Unlock()
	s.cachedResp = nil
}

// Android Response

type AppConfigResponse struct {
	AppVersion string `json:"appVersion"`

	AppChargeFee string `json:"appChargeFee"`

	PaymentGatewayFee string `json:"paymentGatewayFee"`

	GST string `json:"GST"`

	AppOnOffFunction string `json:"appOnOffFunction"`

	AppOffReason string `json:"appOffReason"`

	ActivePaymentGateway string `json:"activePaymentGateway"`

	RazorpayKeyID string `json:"razorpayKeyId"`

	UPIVpa string `json:"upiVpa"`

	UPIName string `json:"upiName"`

	HDFCMerchantID string `json:"hdfcMerchantId"`

	HDFCPaymentLinkUrl string `json:"hdfcPaymentLinkUrl"`

	HDFCSmartGatewayMode string `json:"hdfcSmartGatewayMode"`

	TotalStateList []StateResponse `json:"totalStateList"`
}

type StateResponse struct {
	StateName string `json:"stateName"`

	StateEntryBorderList []string `json:"stateEntryBorderList"`

	TotalSeatCapacityList []SeatResponse `json:"totalSeatCapacityList"`
}

type SeatResponse struct {
	SeatCapacityName string `json:"seatCapacityName"`

	TotalTaxDurationList []DurationResponse `json:"totalTaxDurationList"`
}

type DurationResponse struct {
	TaxDuration string `json:"taxDuration"`

	TotalPayment string `json:"totalPayment"`
}

func (s *AppConfigService) GetAppConfig() (*AppConfigResponse, error) {

	s.cacheMutex.RLock()
	if s.cachedResp != nil && time.Since(s.lastFetched) < 2*time.Minute {
		resp := s.cachedResp
		s.cacheMutex.RUnlock()
		return resp, nil
	}
	s.cacheMutex.RUnlock()

	setting, err := s.Repo.GetAppSetting()

	if err != nil {
		return nil, err
	}

	states, err := s.Repo.GetStates()

	if err != nil {
		return nil, err
	}

	activeGw := setting.ActivePaymentGateway
	if activeGw == "" {
		activeGw = "razorpay"
	}

	rzpKey := setting.RazorpayKeyID
	if setting.RazorpayMode == "live" && setting.RazorpayLiveKeyID != "" {
		rzpKey = setting.RazorpayLiveKeyID
	} else if (setting.RazorpayMode == "test" || setting.RazorpayMode == "") && setting.RazorpayTestKeyID != "" {
		rzpKey = setting.RazorpayTestKeyID
	}
	if rzpKey == "" {
		rzpKey = "rzp_test_5g2K418J9h4Fkl"
	}

	upiVpa := setting.UPIVpa
	if setting.UPIMode == "live" && setting.UPILiveVpa != "" {
		upiVpa = setting.UPILiveVpa
	} else if (setting.UPIMode == "test" || setting.UPIMode == "") && setting.UPITestVpa != "" {
		upiVpa = setting.UPITestVpa
	}
	if upiVpa == "" {
		upiVpa = "parvejgroup.36990394@hdfcbank"
	}

	upiName := setting.UPIName
	if setting.UPIMode == "live" && setting.UPILiveName != "" {
		upiName = setting.UPILiveName
	} else if (setting.UPIMode == "test" || setting.UPIMode == "") && setting.UPITestName != "" {
		upiName = setting.UPITestName
	}
	if upiName == "" {
		upiName = "PARVEJ GROUP"
	}

	hdfcMerchantId := setting.HDFCMerchantID
	if setting.HDFCSmartGatewayMode == "live" && setting.HDFCLiveMerchantID != "" {
		hdfcMerchantId = setting.HDFCLiveMerchantID
	} else if (setting.HDFCSmartGatewayMode == "test" || setting.HDFCSmartGatewayMode == "") && setting.HDFCTestMerchantID != "" {
		hdfcMerchantId = setting.HDFCTestMerchantID
	}
	if hdfcMerchantId == "" {
		hdfcMerchantId = "87658"
	}

	hdfcLinkUrl := setting.HDFCPaymentLinkUrl
	if setting.HDFCSmartGatewayMode == "live" && setting.HDFCLivePaymentLinkUrl != "" {
		hdfcLinkUrl = setting.HDFCLivePaymentLinkUrl
	} else if (setting.HDFCSmartGatewayMode == "test" || setting.HDFCSmartGatewayMode == "") && setting.HDFCTestPaymentLinkUrl != "" {
		hdfcLinkUrl = setting.HDFCTestPaymentLinkUrl
	}
	if hdfcLinkUrl == "" || hdfcLinkUrl == "https://test.smartgateway.hdfcbank.com/session" || hdfcLinkUrl == "https://smartgateway.hdfcbank.com/session" {
		if setting.HDFCSmartGatewayMode == "live" {
			hdfcLinkUrl = "https://smartgateway.hdfc.bank.in"
		} else {
			hdfcLinkUrl = "https://smartgateway.hdfcuat.bank.in"
		}
	}

	// Empty array instead of null
	response := &AppConfigResponse{
		AppVersion:           setting.AppVersion,
		AppChargeFee:         setting.AppChargeFee,
		PaymentGatewayFee:    setting.PaymentGatewayFee,
		GST:                  setting.GST,
		AppOnOffFunction:     setting.AppOnOffFunction,
		AppOffReason:         setting.AppOffReason,
		ActivePaymentGateway: activeGw,
		RazorpayKeyID:        rzpKey,
		UPIVpa:               upiVpa,
		UPIName:              upiName,
		HDFCMerchantID:       hdfcMerchantId,
		HDFCPaymentLinkUrl:   hdfcLinkUrl,
		HDFCSmartGatewayMode: setting.HDFCSmartGatewayMode,
		TotalStateList:       []StateResponse{},
	}

	for _, state := range states {

		stateResponse := StateResponse{

			StateName: state.StateName,

			StateEntryBorderList: []string{},

			TotalSeatCapacityList: []SeatResponse{},
		}

		// Entry Borders

		for _, border := range state.EntryBorders {

			stateResponse.StateEntryBorderList =
				append(
					stateResponse.StateEntryBorderList,
					border.BorderName,
				)

		}

		// Seat Capacity

		for _, seat := range state.SeatCapacities {

			seatResponse := SeatResponse{

				SeatCapacityName: seat.SeatCapacityName,

				TotalTaxDurationList: []DurationResponse{},
			}

			// Tax Duration + Payment
			seenDays := make(map[int]bool)
			for _, rate := range seat.TaxRates {
				if seenDays[rate.TotalDays] {
					continue
				}
				seenDays[rate.TotalDays] = true

				durationResponse := DurationResponse{
					TaxDuration:  rate.DurationName, // New Model Field
					TotalPayment: rate.TotalPayment,
				}

				seatResponse.TotalTaxDurationList =
					append(
						seatResponse.TotalTaxDurationList,
						durationResponse,
					)

			}

			stateResponse.TotalSeatCapacityList =
				append(
					stateResponse.TotalSeatCapacityList,
					seatResponse,
				)

		}

		response.TotalStateList =
			append(
				response.TotalStateList,
				stateResponse,
			)

	}

	s.cacheMutex.Lock()
	s.cachedResp = response
	s.lastFetched = time.Now()
	s.cacheMutex.Unlock()

	return response, nil
}
