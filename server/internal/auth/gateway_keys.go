package auth

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"math/big"
	"strings"

	"golang.org/x/crypto/hkdf"
)

// GatewayKeyPrefix starts every gateway key (docs/adr/0096-gateway-keys.md),
// so a Bearer is read as one without trying to open it as a sealed token, and
// a key pasted where it should not be is recognisable.
const GatewayKeyPrefix = "dshtw_"

const base62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

// NewGatewayKey is a fresh secret: the prefix and 32 random bytes in base62,
// letters and digits only, so a double click selects all of it.
func NewGatewayKey() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	n := new(big.Int).SetBytes(b)
	base := big.NewInt(62)
	var out []byte
	for mod := new(big.Int); n.Sign() > 0; {
		n.DivMod(n, base, mod)
		out = append(out, base62[mod.Int64()])
	}
	// 32 bytes are at most 43 base62 digits; pad so every key has one length.
	for len(out) < 43 {
		out = append(out, '0')
	}
	return GatewayKeyPrefix + string(out), nil
}

// IsGatewayKey is whether a Bearer has a gateway key's shape.
func IsGatewayKey(token string) bool {
	return strings.HasPrefix(token, GatewayKeyPrefix) && len(token) == len(GatewayKeyPrefix)+43
}

// GatewayKeyHash is what a gateway key is stored and looked up as: an
// HMAC-SHA-256 under a key derived from AUTH_SECRET for this purpose alone,
// so a copy of the table opens nothing without the secret.
func (s *Service) GatewayKeyHash(key string) string {
	k := make([]byte, 32)
	if _, err := io.ReadFull(hkdf.New(sha256.New, []byte(s.Secret), []byte("dsh-teamwork.gateway-key"), nil), k); err != nil {
		panic(err)
	}
	m := hmac.New(sha256.New, k)
	m.Write([]byte(key))
	return hex.EncodeToString(m.Sum(nil))
}
