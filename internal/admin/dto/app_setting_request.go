package dto

type UpdateAppSettingRequest struct {
	AppVersion             string `json:"appVersion"`
	AppChargeFee           string `json:"appChargeFee"`
	PaymentGatewayFee      string `json:"paymentGatewayFee"`
	GST                    string `json:"gst"`
	AppOnOffFunction       string `json:"appOnOffFunction"`
	AppOffReason           string `json:"appOffReason"`
	ActivePaymentGateway   string `json:"activePaymentGateway"`
	RazorpayMode           string `json:"razorpayMode"`
	RazorpayTestKeyID      string `json:"razorpayTestKeyId"`
	RazorpayTestKeySecret  string `json:"razorpayTestKeySecret"`
	RazorpayLiveKeyID      string `json:"razorpayLiveKeyId"`
	RazorpayLiveKeySecret  string `json:"razorpayLiveKeySecret"`
	RazorpayKeyID          string `json:"razorpayKeyId"`
	RazorpayKeySecret      string `json:"razorpayKeySecret"`
	UPIMode                string `json:"upiMode"`
	UPITestVpa             string `json:"upiTestVpa"`
	UPITestName            string `json:"upiTestName"`
	UPILiveVpa             string `json:"upiLiveVpa"`
	UPILiveName            string `json:"upiLiveName"`
	UPIVpa                 string `json:"upiVpa"`
	UPIName                string `json:"upiName"`
	HDFCSmartGatewayMode   string `json:"hdfcSmartGatewayMode"`
	HDFCTestMerchantID     string `json:"hdfcTestMerchantId"`
	HDFCTestApiKey         string `json:"hdfcTestApiKey"`
	HDFCTestPaymentLinkUrl string `json:"hdfcTestPaymentLinkUrl"`
	HDFCLiveMerchantID     string `json:"hdfcLiveMerchantId"`
	HDFCLiveApiKey         string `json:"hdfcLiveApiKey"`
	HDFCLivePaymentLinkUrl string `json:"hdfcLivePaymentLinkUrl"`
	HDFCMerchantID         string `json:"hdfcMerchantId"`
	HDFCApiKey             string `json:"hdfcApiKey"`
	HDFCPaymentLinkUrl     string `json:"hdfcPaymentLinkUrl"`
	PhonePeMerchantID      string `json:"phonepeMerchantId"`
	PaytmMerchantID        string `json:"paytmMerchantId"`
	CashfreeAppID          string `json:"cashfreeAppId"`
	FirebaseServerKey      string `json:"firebaseServerKey"`
}
