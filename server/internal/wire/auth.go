package wire

import (
	"net/url"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

// The codes a sign-in answers with when it did not work (AUTH_ERRORS).
const (
	InvalidEmail           = "invalid_email"
	InvalidCode            = "invalid_code"
	CodeExpired            = "code_expired"
	TooManyAttempts        = "too_many_attempts"
	NotAllowed             = "not_allowed"
	Unavailable            = "unavailable"
	InvalidCredentials     = "invalid_credentials"
	WeakPassword           = "weak_password"
	SetupClosed            = "setup_closed"
	PasswordChangeRequired = "password_change_required"
	// CLIForbidden is the Teamwork CLI's token on a route it does not open
	// (ADR 0097).
	CLIForbidden = "cli_forbidden"
	// InvalidScope is an agent's sign-in asking for an access or teams it
	// cannot have (ADR 0108).
	InvalidScope = "invalid_scope"
)

// PasswordMin is the shortest password a person may choose: long rather than
// complicated (NIST SP 800-63B).
const PasswordMin = 10

// emailPattern is the one Zod's z.email() uses, so both servers accept the
// same addresses.
var emailPattern = regexp.MustCompile(`^(?:[A-Za-z0-9_'+\-]+(?:\.[A-Za-z0-9_'+\-]+)*)@(?:[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$`)

// NormalizeEmail is the form an address is stored and compared in.
func NormalizeEmail(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// Email is a normalized address, or ok false.
func Email(s string) (string, bool) {
	e := NormalizeEmail(s)
	return e, len(e) <= 254 && emailPattern.MatchString(e)
}

// ValidPassword is a password a person may choose. Never trimmed: a space is
// part of it.
func ValidPassword(p string) bool {
	n := utf8.RuneCountInString(p)
	return n >= PasswordMin && n <= 256
}

// ValidVerifier is an RFC 7636 code verifier's length: 43 to 128 characters.
func ValidVerifier(v string) bool { return len(v) >= 43 && len(v) <= 128 }

// SixDigits is an emailed sign-in code.
var SixDigits = regexp.MustCompile(`^\d{6}$`)

// PluginChallenge is an RFC 7636 S256 challenge: base64url of a SHA-256.
var PluginChallenge = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)

// PasswordSignIn is POST /api/auth/password/sign-in.
type PasswordSignIn struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// Setup is POST /api/auth/setup: the first account, while none exists.
type Setup struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// ChangePassword is POST /api/auth/password/change.
type ChangePassword struct {
	Current string `json:"current"`
	Next    string `json:"next"`
}

// PluginCode is POST /api/auth/plugin/code: confirm, and get a code bound to
// the challenge; with redirectUri, where the code may be sent; with client
// "cli", a code for the Teamwork CLI rather than the plugin (ADR 0097).
type PluginCode struct {
	Challenge   string `json:"challenge"`
	RedirectURI string `json:"redirectUri,omitempty"`
	Client      string `json:"client,omitempty"`
	// Access and Teams are the CLI's scope (ADR 0108): read or write
	// (write when empty), and the teams it reaches (every one when empty).
	Access string   `json:"access,omitempty"`
	Teams  []string `json:"teams,omitempty"`
}

// PluginToken is POST /api/auth/plugin/token, the plugin's exchange.
type PluginToken struct {
	Code     string `json:"code"`
	Verifier string `json:"verifier"`
	// Device names what the client runs on, for the account's devices
	// page: the phone app sends its model. Optional.
	Device string `json:"device,omitempty"`
}

// MaxDevice is the most characters a client's device name may have.
const MaxDevice = 64

// DeviceName is a client's device name as it is kept: trimmed, with no
// control characters, empty for none; ok is false past MaxDevice.
func DeviceName(s string) (name string, ok bool) {
	name = strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}
		return r
	}, s))
	return name, utf8.RuneCountInString(name) <= MaxDevice
}

// AppReturn is the official phone app's sign-in address, the scheme it owns:
// every server sends the app its code there (ADR 0010, ADR 0046).
const AppReturn = "dshteamwork://sign-in"

// ReturnTo is where a plugin code may be sent instead of shown: the DSH
// plugin's loopback listener (ADR 0012), or the phone app's AppReturn.
type ReturnTo struct {
	URL string `json:"url"`
	To  string `json:"to"` // "dsh" or "app"
}

// ReturnAddress decides a redirect_uri: RFC 8252 §7.3 plain http to the IPv4
// loopback literal on an explicit port, or exactly AppReturn.
func ReturnAddress(uri string) (ReturnTo, bool) {
	if u, err := url.Parse(uri); err == nil && u.Scheme == "http" && u.Hostname() == "127.0.0.1" && u.Port() != "" && u.User == nil {
		return ReturnTo{URL: uri, To: "dsh"}, true
	}
	if uri == AppReturn {
		return ReturnTo{URL: uri, To: "app"}, true
	}
	return ReturnTo{}, false
}

// ReturnPath is where to go after signing in: a path on this site, or
// fallback. Anything that could leave the origin is the fallback.
func ReturnPath(asked, fallback string) string {
	if asked == "" || len(asked) > 512 || !strings.HasPrefix(asked, "/") || strings.HasPrefix(asked, "//") {
		return fallback
	}
	for _, r := range asked {
		if r == '\\' || r < 0x20 {
			return fallback
		}
	}
	u, err := url.Parse("https://return.invalid" + asked)
	if err != nil || u.Host != "return.invalid" {
		return fallback
	}
	return asked
}
