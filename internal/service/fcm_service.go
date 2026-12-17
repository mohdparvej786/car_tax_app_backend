package service

import (
	"bytes"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
)

type FCMService struct {
	jsonPath    string
	tokenCache  string
	tokenExpiry time.Time
}

func NewFCMService(jsonPath string) *FCMService {
	return &FCMService{
		jsonPath: jsonPath,
	}
}

type ServiceAccount struct {
	Type        string `json:"type"`
	ProjectID   string `json:"project_id"`
	PrivateKey  string `json:"private_key"`
	ClientEmail string `json:"client_email"`
	TokenURI    string `json:"token_uri"`
}

func (f *FCMService) GetAccessToken() (string, string, error) {
	if f.tokenCache != "" && time.Now().Before(f.tokenExpiry) {
		sa, _ := f.readServiceAccount()
		projID := "mycartaxapp"
		if sa != nil && sa.ProjectID != "" {
			projID = sa.ProjectID
		}
		return f.tokenCache, projID, nil
	}

	sa, err := f.readServiceAccount()
	if err != nil {
		return "", "", err
	}

	block, _ := pem.Decode([]byte(sa.PrivateKey))
	if block == nil {
		return "", "", fmt.Errorf("failed to decode PEM block containing private key")
	}

	parsedKey, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		parsedKey, err = x509.ParsePKCS1PrivateKey(block.Bytes)
		if err != nil {
			return "", "", fmt.Errorf("failed to parse RSA private key: %v", err)
		}
	}

	rsaKey, ok := parsedKey.(*rsa.PrivateKey)
	if !ok {
		return "", "", fmt.Errorf("key is not RSA private key")
	}

	signedToken, err := createSignedJWT(sa.ClientEmail, rsaKey)
	if err != nil {
		return "", "", fmt.Errorf("failed to sign JWT token: %v", err)
	}

	resp, err := http.PostForm("https://oauth2.googleapis.com/token", map[string][]string{
		"grant_type": {"urn:ietf:params:oauth:grant-type:jwt-bearer"},
		"assertion":  {signedToken},
	})
	if err != nil {
		return "", "", fmt.Errorf("oauth2 token request failed: %v", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var tokenResp struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}

	if err := json.Unmarshal(body, &tokenResp); err != nil || tokenResp.AccessToken == "" {
		return "", "", fmt.Errorf("oauth2 response error: %s", string(body))
	}

	f.tokenCache = tokenResp.AccessToken
	f.tokenExpiry = time.Now().Add(50 * time.Minute)
	return f.tokenCache, sa.ProjectID, nil
}

func createSignedJWT(clientEmail string, privateKey *rsa.PrivateKey) (string, error) {
	now := time.Now().Unix()
	header := base64UrlEncode([]byte(`{"alg":"RS256","typ":"JWT"}`))

	claimsObj := map[string]interface{}{
		"iss":   clientEmail,
		"scope": "https://www.googleapis.com/auth/firebase.messaging",
		"aud":   "https://oauth2.googleapis.com/token",
		"exp":   now + 3600,
		"iat":   now,
	}
	claimsBytes, _ := json.Marshal(claimsObj)
	claims := base64UrlEncode(claimsBytes)

	unsignedToken := header + "." + claims
	hashed := sha256.Sum256([]byte(unsignedToken))

	sigBytes, err := rsa.SignPKCS1v15(rand.Reader, privateKey, crypto.SHA256, hashed[:])
	if err != nil {
		return "", err
	}

	signature := base64UrlEncode(sigBytes)
	return unsignedToken + "." + signature, nil
}

func base64UrlEncode(data []byte) string {
	s := base64.URLEncoding.EncodeToString(data)
	return strings.TrimRight(s, "=")
}

func (f *FCMService) readServiceAccount() (*ServiceAccount, error) {
	data, err := os.ReadFile(f.jsonPath)
	if err != nil {
		data, err = os.ReadFile("./service_account.json")
		if err != nil {
			return nil, fmt.Errorf("service account file not found")
		}
	}
	var sa ServiceAccount
	if err := json.Unmarshal(data, &sa); err != nil {
		return nil, err
	}
	return &sa, nil
}

func (f *FCMService) SendPushNotification(target string, title string, body string, imageUrl string) error {
	accessToken, projectID, err := f.GetAccessToken()
	if err != nil {
		log.Printf("⚠️ [FCM HTTP v1 Warning] Service account error: %v", err)
		return err
	}

	url := fmt.Sprintf("https://fcm.googleapis.com/v1/projects/%s/messages:send", projectID)

	messageMap := map[string]interface{}{
		"notification": map[string]interface{}{
			"title": title,
			"body":  body,
		},
		"data": map[string]interface{}{
			"title": title,
			"body":  body,
		},
	}

	if imageUrl != "" {
		messageMap["notification"].(map[string]interface{})["image"] = imageUrl
		messageMap["data"].(map[string]interface{})["image"] = imageUrl
	}

	if target == "/topics/all_users" || (len(target) > 0 && target[0] != 'f' && len(target) < 50) {
		messageMap["topic"] = "all_users"
	} else {
		messageMap["token"] = target
	}

	payload := map[string]interface{}{
		"message": messageMap,
	}

	jsonBytes, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonBytes))
	if err != nil {
		return err
	}

	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("❌ [FCM HTTP v1 Error]: %v", err)
		return err
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)
	log.Printf("🎉 [FCM HTTP v1 Response] Status: %s | Response: %s", resp.Status, string(respBody))
	return nil
}
