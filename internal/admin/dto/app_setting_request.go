package dto

type UpdateAppSettingRequest struct {
	AppVersion           string `json:"appVersion"`
	AppChargeFee         string `json:"appChargeFee"`
	PaymentGatewayFee    string `json:"paymentGatewayFee"`
	GST                  string `json:"gst"`
	AppOnOffFunction     string `json:"appOnOffFunction"`
	AppOffReason         string `json:"appOffReason"`
	ActivePaymentGateway string `json:"activePaymentGateway"`
	RazorpayKeyID        string `json:"razorpayKeyId"`
	RazorpayKeySecret    string `json:"razorpayKeySecret"`
	UPIVpa               string `json:"upiVpa"`
	UPIName              string `json:"upiName"`
	PhonePeMerchantID    string `json:"phonepeMerchantId"`
	PaytmMerchantID      string `json:"paytmMerchantId"`
	CashfreeAppID        string `json:"cashfreeAppId"`
}
