package utils

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"encoding/base32"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	qrcode "github.com/skip2/go-qrcode"
	"golang.org/x/crypto/bcrypt"
)

const (
	CookieSession    = "pg_admin_session"
	CookiePending2FA = "pg_admin_pending_2fa"

	StageFull       = "full"
	StagePending2FA = "pending_2fa"

	FullSessionTTL = 8 * time.Hour
	Pending2FATTL  = 5 * time.Minute
)

type SessionClaims struct {
	UID   uint   `json:"uid"`
	TV    int    `json:"tv"`
	Stage string `json:"stage"`
	Exp   int64  `json:"exp"`
}

func HashPassword(plain string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(plain), 12)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

func CheckPassword(hash, plain string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(plain)) == nil
}

func SHA256Hex(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}

func deriveAESKey(secret string) []byte {
	sum := sha256.Sum256([]byte("pg-enc-v1:" + secret))
	return sum[:]
}

func EncryptString(secret, plaintext string) (string, error) {
	if plaintext == "" {
		return "", nil
	}
	block, err := aes.NewCipher(deriveAESKey(secret))
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return base64.StdEncoding.EncodeToString(sealed), nil
}

func DecryptString(secret, encoded string) (string, error) {
	if encoded == "" {
		return "", nil
	}
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(deriveAESKey(secret))
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	ns := gcm.NonceSize()
	if len(raw) < ns {
		return "", errors.New("ciphertext too short")
	}
	plain, err := gcm.Open(nil, raw[:ns], raw[ns:], nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

func signHMAC(secret string, payload []byte) []byte {
	mac := hmac.New(sha256.New, []byte("pg-tok-v1:"+secret))
	mac.Write(payload)
	return mac.Sum(nil)
}

func CreateSessionToken(secret string, uid uint, tokenVersion int, stage string, ttl time.Duration) (string, error) {
	claims := SessionClaims{
		UID:   uid,
		TV:    tokenVersion,
		Stage: stage,
		Exp:   time.Now().Add(ttl).Unix(),
	}
	raw, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	payloadB64 := base64.RawURLEncoding.EncodeToString(raw)
	sigB64 := base64.RawURLEncoding.EncodeToString(signHMAC(secret, []byte(payloadB64)))
	return payloadB64 + "." + sigB64, nil
}

func VerifySessionToken(secret, token, expectedStage string) (*SessionClaims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return nil, errors.New("malformed token")
	}
	expectedSig := signHMAC(secret, []byte(parts[0]))
	actualSig, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || !hmac.Equal(expectedSig, actualSig) {
		return nil, errors.New("invalid signature")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, errors.New("invalid payload")
	}
	var claims SessionClaims
	if err := json.Unmarshal(raw, &claims); err != nil {
		return nil, err
	}
	if claims.Stage != expectedStage {
		return nil, errors.New("invalid token stage")
	}
	if time.Now().Unix() > claims.Exp {
		return nil, errors.New("token expired")
	}
	return &claims, nil
}

// --- RFC 6238 TOTP (Google Authenticator compatible) ---

var totpBase32 = base32.StdEncoding.WithPadding(base32.NoPadding)

func GenerateTOTPSecret() (string, error) {
	buf := make([]byte, 20)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return totpBase32.EncodeToString(buf), nil
}

func BuildOTPAuthURI(issuer, account, secret string) string {
	label := url.PathEscape(issuer + ":" + account)
	q := url.Values{}
	q.Set("secret", secret)
	q.Set("issuer", issuer)
	q.Set("algorithm", "SHA1")
	q.Set("digits", "6")
	q.Set("period", "30")
	return "otpauth://totp/" + label + "?" + q.Encode()
}

func GenerateQRCodePNGDataURI(content string) (string, error) {
	png, err := qrcode.Encode(content, qrcode.Medium, 256)
	if err != nil {
		return "", err
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(png), nil
}

func totpCodeAt(secret string, counter uint64) (string, error) {
	key, err := totpBase32.DecodeString(strings.ToUpper(strings.ReplaceAll(strings.TrimSpace(secret), " ", "")))
	if err != nil {
		return "", err
	}
	var msg [8]byte
	binary.BigEndian.PutUint64(msg[:], counter)
	mac := hmac.New(sha1.New, key)
	mac.Write(msg[:])
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0x0f
	code := (uint32(sum[offset]&0x7f) << 24) |
		(uint32(sum[offset+1]) << 16) |
		(uint32(sum[offset+2]) << 8) |
		uint32(sum[offset+3])
	return fmt.Sprintf("%06d", code%1000000), nil
}

func VerifyTOTP(secret, code string) bool {
	clean := strings.ReplaceAll(strings.TrimSpace(code), " ", "")
	if len(clean) != 6 {
		return false
	}
	for _, ch := range clean {
		if ch < '0' || ch > '9' {
			return false
		}
	}
	step := uint64(time.Now().Unix() / 30)
	for _, delta := range []int64{-1, 0, 1} {
		if delta < 0 && step == 0 {
			continue
		}
		candidate, err := totpCodeAt(secret, uint64(int64(step)+delta))
		if err != nil {
			return false
		}
		if hmac.Equal([]byte(candidate), []byte(clean)) {
			return true
		}
	}
	return false
}

// --- Recovery Codes ---

func GenerateRecoveryCodes(count int) ([]string, string, error) {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	plain := make([]string, 0, count)
	hashes := make([]string, 0, count)
	for i := 0; i < count; i++ {
		buf := make([]byte, 8)
		if _, err := rand.Read(buf); err != nil {
			return nil, "", err
		}
		var sb strings.Builder
		for j, b := range buf {
			if j == 4 {
				sb.WriteByte('-')
			}
			sb.WriteByte(alphabet[int(b)%len(alphabet)])
		}
		code := sb.String()
		hash, err := HashPassword(strings.ReplaceAll(code, "-", ""))
		if err != nil {
			return nil, "", err
		}
		plain = append(plain, code)
		hashes = append(hashes, hash)
	}
	b, _ := json.Marshal(hashes)
	return plain, string(b), nil
}

func ConsumeRecoveryCode(hashesJSON, input string) (bool, string) {
	normalized := strings.ToUpper(strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(input), "-", ""), " ", ""))
	if len(normalized) != 8 || hashesJSON == "" {
		return false, hashesJSON
	}
	var hashes []string
	if err := json.Unmarshal([]byte(hashesJSON), &hashes); err != nil {
		return false, hashesJSON
	}
	for i, h := range hashes {
		if CheckPassword(h, normalized) {
			updated := append(hashes[:i], hashes[i+1:]...)
			b, _ := json.Marshal(updated)
			return true, string(b)
		}
	}
	return false, hashesJSON
}

// --- HTTP / Cookie Helpers ---

func GetClientIP(c *gin.Context) string {
	if cf := strings.TrimSpace(c.GetHeader("CF-Connecting-IP")); cf != "" {
		return cf
	}
	if xff := strings.TrimSpace(c.GetHeader("X-Forwarded-For")); xff != "" {
		parts := strings.Split(xff, ",")
		if len(parts) > 0 && strings.TrimSpace(parts[0]) != "" {
			return strings.TrimSpace(parts[0])
		}
	}
	return c.ClientIP()
}

func IsHTTPSRequest(c *gin.Context) bool {
	if c.Request.TLS != nil {
		return true
	}
	if strings.EqualFold(c.GetHeader("X-Forwarded-Proto"), "https") {
		return true
	}
	if strings.Contains(strings.ToLower(c.GetHeader("CF-Visitor")), `"https"`) {
		return true
	}
	return false
}

func SetAuthCookie(c *gin.Context, name, value string, maxAgeSeconds int) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     "/",
		MaxAge:   maxAgeSeconds,
		HttpOnly: true,
		Secure:   IsHTTPSRequest(c),
		SameSite: http.SameSiteStrictMode,
	})
}

func ClearAuthCookie(c *gin.Context, name string) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   IsHTTPSRequest(c),
		SameSite: http.SameSiteStrictMode,
	})
}

func OnlyDigits(s string) string {
	var sb strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			sb.WriteRune(r)
		}
	}
	return sb.String()
}
