package database

import (
	"log"
	"strconv"

	"github.com/mps/car-tax-backend/internal/models"
	"gorm.io/gorm"
)

func SeedData(db *gorm.DB) {

	// =========================
	// APP SETTINGS
	// =========================

	var setting models.AppSetting
	if err := db.First(&setting).Error; err != nil {
		db.Create(&models.AppSetting{
			AppVersion:           "1.0.0+1",
			AppChargeFee:         "20",
			PaymentGatewayFee:    "2%",
			GST:                  "18%",
			AppOnOffFunction:     "on",
			AppOffReason:         "",
			ActivePaymentGateway: "razorpay",
			RazorpayMode:         "live",
			RazorpayTestKeyID:    "rzp_test_5g2K418J9h4Fkl",
			RazorpayLiveKeyID:    "rzp_live_UBHsscdXYSISp1",
			RazorpayKeyID:        "rzp_live_UBHsscdXYSISp1",
			UPIMode:              "live",
			UPITestVpa:           "9896386144@ybl",
			UPITestName:          "PARVEJ GROUP TEST",
			UPILiveVpa:           "parvejgroup.36990394@hdfcbank",
			UPILiveName:          "PARVEJ GROUP",
			UPIVpa:               "parvejgroup.36990394@hdfcbank",
			UPIName:              "PARVEJ GROUP",
			IsActive:             true,
		})
		log.Println("✅ App Setting Added")
	} else {
		updated := false
		if setting.UPIVpa == "" || setting.UPIVpa == "9896386144@ybl" {
			setting.UPIVpa = "parvejgroup.36990394@hdfcbank"
			updated = true
		}
		if setting.UPIName == "" {
			setting.UPIName = "PARVEJ GROUP"
			updated = true
		}
		if setting.UPILiveVpa == "" {
			setting.UPILiveVpa = "parvejgroup.36990394@hdfcbank"
			updated = true
		}
		if setting.UPILiveName == "" {
			setting.UPILiveName = "PARVEJ GROUP"
			updated = true
		}
		if setting.UPITestVpa == "" {
			setting.UPITestVpa = "9896386144@ybl"
			updated = true
		}
		if setting.UPITestName == "" {
			setting.UPITestName = "PARVEJ GROUP TEST"
			updated = true
		}
		if setting.UPIMode == "" {
			setting.UPIMode = "live"
			updated = true
		}
		if setting.HDFCTestMerchantID == "" || setting.HDFCTestMerchantID == "HDFC_TEST_MID_36990394" {
			setting.HDFCTestMerchantID = "hdfcmaster"
			updated = true
		}
		if setting.HDFCTestApiKey == "" {
			setting.HDFCTestApiKey = "test_key_uuid_hdfcmaster"
			updated = true
		}
		if setting.HDFCTestPaymentLinkUrl == "" || setting.HDFCTestPaymentLinkUrl == "https://smartgateway.hdfcbank.com/session" || setting.HDFCTestPaymentLinkUrl == "https://test.smartgateway.hdfcbank.com/session" {
			setting.HDFCTestPaymentLinkUrl = "https://smartgateway.hdfcuat.bank.in"
			updated = true
		}
		if setting.HDFCLiveMerchantID == "" || setting.HDFCLiveMerchantID == "HDFC_SMART_MID_36990394" {
			setting.HDFCLiveMerchantID = "87658"
			updated = true
		}
		if setting.HDFCLivePaymentLinkUrl == "" || setting.HDFCLivePaymentLinkUrl == "https://smartgateway.hdfcbank.com/session" {
			setting.HDFCLivePaymentLinkUrl = "https://smartgateway.hdfc.bank.in"
			updated = true
		}
		if setting.HDFCMerchantID == "" || setting.HDFCMerchantID == "HDFC_SMART_MID_36990394" {
			setting.HDFCMerchantID = "87658"
			updated = true
		}
		if setting.HDFCPaymentLinkUrl == "" || setting.HDFCPaymentLinkUrl == "https://smartgateway.hdfcbank.com/session" {
			setting.HDFCPaymentLinkUrl = "https://smartgateway.hdfc.bank.in"
			updated = true
		}
		if setting.HDFCPaymentLinkUrl == "" {
			setting.HDFCPaymentLinkUrl = "https://smartgateway.hdfcbank.com/session"
			updated = true
		}
		if setting.HDFCSmartGatewayMode == "" {
			setting.HDFCSmartGatewayMode = "live"
			updated = true
		}
		if setting.RazorpayTestKeyID == "" {
			setting.RazorpayTestKeyID = "rzp_test_5g2K418J9h4Fkl"
			updated = true
		}
		if setting.RazorpayLiveKeyID == "" {
			setting.RazorpayLiveKeyID = "rzp_live_UBHsscdXYSISp1"
			updated = true
		}
		if setting.RazorpayMode == "" {
			setting.RazorpayMode = "live"
			updated = true
		}
		if updated {
			db.Save(&setting)
			log.Println("✅ App Setting Defaults Updated")
		}
	}

	// =========================
	// STATES
	// =========================

	var up models.State

	db.Where("state_name=?", "UTTAR PRADESH").
		FirstOrCreate(
			&up,
			models.State{

				StateName:    "UTTAR PRADESH",
				DisplayOrder: 1,
				IsActive:     true,
			},
		)

	var haryana models.State

	db.Where("state_name=?", "HARYANA").
		FirstOrCreate(
			&haryana,
			models.State{

				StateName:    "HARYANA",
				DisplayOrder: 2,
				IsActive:     true,
			},
		)

	log.Println("✅ States Added")

	// =========================
	// ENTRY BORDERS
	// =========================

	borders := []models.EntryBorder{

		{
			StateID:      up.ID,
			BorderName:   "AGRA",
			DisplayOrder: 1,
			IsActive:     true,
		},

		{
			StateID:      up.ID,
			BorderName:   "BAGHPAT",
			DisplayOrder: 2,
			IsActive:     true,
		},

		{
			StateID:      up.ID,
			BorderName:   "ALIGARH",
			DisplayOrder: 3,
			IsActive:     true,
		},

		{
			StateID:      haryana.ID,
			BorderName:   "GURUGRAM",
			DisplayOrder: 1,
			IsActive:     true,
		},

		{
			StateID:      haryana.ID,
			BorderName:   "HODAL",
			DisplayOrder: 2,
			IsActive:     true,
		},

		{
			StateID:      haryana.ID,
			BorderName:   "MEWAT",
			DisplayOrder: 3,
			IsActive:     true,
		},
	}

	for _, b := range borders {

		db.FirstOrCreate(
			&models.EntryBorder{},
			models.EntryBorder{

				StateID:      b.StateID,
				BorderName:   b.BorderName,
				DisplayOrder: b.DisplayOrder,
				IsActive:     true,
			},
		)
	}

	log.Println("✅ Borders Added")

	// =========================
	// SEAT CAPACITY
	// =========================

	states := []models.State{up, haryana}

	for _, state := range states {

		seats := []string{
			"5",
			"6",
			"7",
		}

		for index, seat := range seats {

			db.FirstOrCreate(
				&models.SeatCapacity{},

				models.SeatCapacity{

					StateID: state.ID,

					SeatCapacityName: seat,

					DisplayOrder: index + 1,

					IsActive: true,
				},
			)

		}

	}

	log.Println("✅ Seat Capacity Added")

	// =========================
	// TAX RATES (Dynamic Pricing Engine)
	// =========================

	upRates := map[string]map[string]string{

		"5": {
			"1": "120",
			"2": "240",
			"3": "360",
			"4": "360",
			"5": "360",
			"6": "360",
			"7": "360",
		},

		"6": {
			"1": "180",
			"2": "360",
			"3": "540",
		},

		"7": {
			"1": "210",
			"2": "420",
			"3": "630",
		},
	}

	haryanaRates := map[string]map[string]string{

		"5": {
			"1": "150",
			"2": "250",
			"3": "378",
			"4": "400",
			"5": "420",
			"6": "620",
			"7": "620",
		},

		"6": {
			"1": "160",
			"2": "360",
			"3": "520",
		},

		"7": {
			"1": "210",
			"2": "420",
			"3": "630",
		},
	}

	var allSeats []models.SeatCapacity
	db.Find(&allSeats)

	insertRates := func(
		stateID uint,
		rates map[string]map[string]string,
	) {
		// Clean up any old " DAY" records first for this state
		db.Where("state_id = ? AND duration_name LIKE ?", stateID, "% DAY%").Delete(&models.TaxRate{})

		for _, seat := range allSeats {

			if seat.StateID != stateID {
				continue
			}

			durations, ok := rates[seat.SeatCapacityName]
			if !ok {
				continue
			}

			for dur, amount := range durations {
				days, _ := strconv.Atoi(dur)
				// Use a more specific check to avoid duplicates and fix the " DAY" issue
				var existing models.TaxRate
				err := db.Where("state_id = ? AND seat_capacity_id = ? AND total_days = ?", stateID, seat.ID, days).First(&existing).Error

				if err == gorm.ErrRecordNotFound {
					db.Create(&models.TaxRate{
						StateID:        stateID,
						SeatCapacityID: seat.ID,
						DurationName:   dur,
						TotalDays:      days,
						TotalPayment:   amount,
						DisplayOrder:   days,
						IsActive:       true,
					})
				} else {
					// Ensure it's exactly what we want
					db.Model(&existing).Updates(map[string]interface{}{
						"duration_name": dur,
						"total_payment": amount,
						"display_order": days,
					})
				}
			}
		}
	}

	insertRates(up.ID, upRates)
	insertRates(haryana.ID, haryanaRates)

	log.Println("✅ Tax Rates Seeded")
}
