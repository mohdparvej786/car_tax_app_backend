package dto

type UpdateAppSettingRequest struct {
	AppVersion        string `json:"appVersion"`
	AppChargeFee      string `json:"appChargeFee"`
	PaymentGatewayFee string `json:"paymentGatewayFee"`
	GST               string `json:"gst"`
	AppOnOffFunction  string `json:"appOnOffFunction"`
	AppOffReason      string `json:"appOffReason"`
}
