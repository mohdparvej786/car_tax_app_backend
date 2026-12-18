package utils

import (
	"testing"
	"time"
)

func TestSessionTokenAndStageIsolation(t *testing.T) {
	secret := "test-super-secret-key-12345"
	tok, err := CreateSessionToken(secret, 42, 3, StagePending2FA, time.Minute)
	if err != nil {
		t.Fatalf("CreateSessionToken failed: %v", err)
	}
	if _, err := VerifySessionToken(secret, tok, StageFull); err == nil {
		t.Fatal("pending_2fa token must NOT verify as full session")
	}
	claims, err := VerifySessionToken(secret, tok, StagePending2FA)
	if err != nil {
		t.Fatalf("expected valid pending_2fa token, got: %v", err)
	}
	if claims.UID != 42 || claims.TV != 3 {
		t.Fatalf("unexpected claims: %+v", claims)
	}
	if _, err := VerifySessionToken("wrong-secret", tok, StagePending2FA); err == nil {
		t.Fatal("token must fail with wrong secret")
	}
}

func TestEncryptDecryptString(t *testing.T) {
	secret := "enc-secret-key-xyz"
	plain := "234567891234"
	enc, err := EncryptString(secret, plain)
	if err != nil || enc == plain {
		t.Fatalf("EncryptString failed or leaked plaintext: %v", err)
	}
	dec, err := DecryptString(secret, enc)
	if err != nil || dec != plain {
		t.Fatalf("DecryptString mismatch: got %q err %v", dec, err)
	}
}

func TestTOTPAndRecoveryCodes(t *testing.T) {
	secret, err := GenerateTOTPSecret()
	if err != nil {
		t.Fatalf("GenerateTOTPSecret failed: %v", err)
	}
	step := uint64(time.Now().Unix() / 30)
	code, err := totpCodeAt(secret, step)
	if err != nil || len(code) != 6 {
		t.Fatalf("totpCodeAt failed: %v %q", err, code)
	}
	if !VerifyTOTP(secret, code) {
		t.Fatal("VerifyTOTP should accept current valid code")
	}
	if VerifyTOTP(secret, "000000") && code != "000000" {
		t.Fatal("VerifyTOTP should reject wrong code")
	}

	plainCodes, hashesJSON, err := GenerateRecoveryCodes(8)
	if err != nil || len(plainCodes) != 8 {
		t.Fatalf("GenerateRecoveryCodes failed: %v", err)
	}
	matched, updated := ConsumeRecoveryCode(hashesJSON, plainCodes[0])
	if !matched {
		t.Fatal("expected first recovery code to match")
	}
	matchedAgain, _ := ConsumeRecoveryCode(updated, plainCodes[0])
	if matchedAgain {
		t.Fatal("recovery code must be single-use")
	}
}
