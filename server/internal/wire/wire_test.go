package wire_test

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// A preset as an admin writes it: a prompt and tools, and no model.
const preset = `"kind":"preset","name":"Review","data":{"description":"Review code","requiredTools":["Read"],"optionalTools":%s,"systemPrompt":"Do not interpolate {{text}}"%s}`

func config(t *testing.T, body string) error {
	t.Helper()
	var c wire.ConfigInput
	if err := json.Unmarshal([]byte(body), &c); err != nil {
		t.Fatalf("unmarshal %s: %v", body, err)
	}
	return c.Validate()
}

func presetWith(optionalTools, extra string) string {
	return "{" + fmt.Sprintf(preset, optionalTools, extra) + "}"
}

func TestPresetParses(t *testing.T) {
	var c wire.ConfigInput
	if err := json.Unmarshal([]byte(presetWith(`["Shell"]`, "")), &c); err != nil {
		t.Fatal(err)
	}
	if err := c.Validate(); err != nil {
		t.Fatalf("preset: %v", err)
	}
	if c.Preset == nil || c.Preset.SystemPrompt != "Do not interpolate {{text}}" || len(c.Preset.OptionalTools) != 1 {
		t.Fatalf("parsed preset: %+v", c.Preset)
	}
}

// A preset names no model, as DSH's own agent presets do (ADR 0079): every
// field that once chose one is refused, not silently kept.
func TestPresetNamesNoModel(t *testing.T) {
	for _, field := range []string{`"modelConfigId":"m"`, `"inheritModel":true`, `"provider":"kimi"`, `"model":"legacy"`, `"contextWindow":8192`, `"maxTokens":1024`} {
		if config(t, presetWith(`["Shell"]`, ","+field)) == nil {
			t.Fatalf("accepted a preset with %s", field)
		}
	}
}

// A preset keeps an avatar id of any known shape, so a newer client's avatar survives an older server.
func TestPresetAvatarIsAnIdShape(t *testing.T) {
	var c wire.ConfigInput
	if err := json.Unmarshal([]byte(presetWith(`["Shell"]`, `,"avatar":"flask"`)), &c); err != nil || c.Validate() != nil || c.Preset.Avatar != "flask" {
		t.Fatalf("preset with an avatar: %v %+v", err, c.Preset)
	}
	for _, bad := range []string{`"Flask"`, `"../x"`, `"a b"`, `"` + strings.Repeat("a", 41) + `"`} {
		if config(t, presetWith(`["Shell"]`, `,"avatar":`+bad)) == nil {
			t.Fatalf("accepted avatar %s", bad)
		}
	}
}

func TestConfigInputRefusesDuplicates(t *testing.T) {
	if config(t, presetWith(`["Read"]`, "")) == nil {
		t.Fatal("accepted a tool listed as both required and optional")
	}
}

// No URL or key can ride along in a field the kind does not declare.
func TestConfigInputRefusesUndeclaredFields(t *testing.T) {
	for _, body := range []string{
		`{"kind":"model","name":"m","data":{"provider":"p","model":"m","apiKey":"k"}}`,
		`{"kind":"plugin","name":"p","data":{"package":"x","version":"1.0.0","url":"https://x"}}`,
		// A preset depends on no plugin, skill or MCP server (ADR 0104).
		`{"kind":"preset","name":"p","data":{"pluginDependencies":[{"pluginConfigId":"p1","version":"1.0.0"}]}}`,
		`{"kind":"preset","name":"p","data":{"skills":[{"configId":"s1","version":1}]}}`,
		`{"kind":"preset","name":"p","data":{"mcpServers":[{"configId":"m1","version":1}]}}`,
	} {
		if config(t, body) == nil {
			t.Errorf("accepted %s", body)
		}
	}
}

// Only the service hosting a model marks it offline (edition.OwnedModel): an
// admin's model cannot carry the mark to hide itself from members' DSH.
func TestAnAdminsModelIsNeverOffline(t *testing.T) {
	if config(t, `{"kind":"model","name":"m","data":{"provider":"p","model":"m","offline":true}}`) == nil {
		t.Fatal("accepted an admin's model marked offline")
	}
	if err := config(t, `{"kind":"model","name":"m","data":{"provider":"p","model":"m","offline":false}}`); err != nil {
		t.Fatalf("refused a model not marked offline: %v", err)
	}
}

// The provider name a hosted model carries is the service's alone: neither a
// team provider nor an admin's model may take it and read as a platform model.
func TestHostedProviderNameIsReserved(t *testing.T) {
	p := wire.Provider{Name: " hosted ", BaseURL: "https://api.example.com/v1", APIKey: "k"}
	if p.Validate() == nil {
		t.Fatal("accepted a team provider named hosted")
	}
	if config(t, `{"kind":"model","name":"m","data":{"provider":"hosted","model":"m"}}`) == nil {
		t.Fatal("accepted an admin's model naming the hosted provider")
	}
	p.Name = "hosted-2"
	if err := p.Validate(); err != nil {
		t.Fatalf("refused an ordinary provider name: %v", err)
	}
}

func TestConfigInputPinsPluginToExactVersion(t *testing.T) {
	if config(t, `{"kind":"plugin","name":"p","data":{"package":"@a/b","version":"^1.0.0"}}`) == nil {
		t.Fatal("accepted a version range")
	}
	if err := config(t, `{"kind":"plugin","name":"p","data":{"package":"@a/b","version":"1.0.0-rc.1"}}`); err != nil {
		t.Fatalf("refused an exact prerelease: %v", err)
	}
}

func TestUpdateConfigNamesItsVersion(t *testing.T) {
	update := func(body string) error {
		var u wire.UpdateConfig
		if err := json.Unmarshal([]byte(body), &u); err != nil {
			t.Fatal(err)
		}
		return u.Validate()
	}
	if update(presetWith(`["Shell"]`, "")) == nil {
		t.Fatal("accepted an edit without a version")
	}
	withVersion := presetWith(`["Shell"]`, "")
	withVersion = withVersion[:len(withVersion)-1] + `,"version":1}`
	if err := update(withVersion); err != nil {
		t.Fatalf("refused an edit with a version: %v", err)
	}
}

func TestReturnPathStaysOnOrigin(t *testing.T) {
	for asked, want := range map[string]string{
		"/settings?tab=a#x":     "/settings?tab=a#x",
		"https://evil.example/": "/",
		"//evil.example/":       "/",
		`/\evil.example`:        "/",
		"/a\nb":                 "/",
		"settings":              "/",
		"":                      "/",
	} {
		if got := wire.ReturnPath(asked, "/"); got != want {
			t.Errorf("ReturnPath(%q) = %q, want %q", asked, got, want)
		}
	}
	if got := wire.ReturnPath("//x", "/dashboard"); got != "/dashboard" {
		t.Errorf("fallback: got %q", got)
	}
}

func TestVerifyCodeInput(t *testing.T) {
	if got, ok := wire.Email(" A@Example.com "); !ok || got != "a@example.com" {
		t.Errorf("Email normalised to %q, %v", got, ok)
	}
	for code, want := range map[string]bool{"123456": true, "12345a": false, "12345": false, "1234567": false, " 123456": false} {
		if wire.SixDigits.MatchString(code) != want {
			t.Errorf("SixDigits(%q) = %v", code, !want)
		}
	}
}

// Where a code may be sent instead of shown (ADR 0010, ADR 0012, ADR 0046).
func TestReturnAddress(t *testing.T) {
	if got, ok := wire.ReturnAddress(wire.AppReturn); !ok || got != (wire.ReturnTo{URL: wire.AppReturn, To: "app"}) {
		t.Errorf("the app's address: %+v %v", got, ok)
	}
	for _, uri := range []string{"https://evil.example/sign-in", "dshteamwork://other", "dshteamwork://sign-in.evil", "dshteamwork://sign-in/x", "evil://dshteamwork://sign-in", ""} {
		if got, ok := wire.ReturnAddress(uri); ok {
			t.Errorf("accepted %q as %+v", uri, got)
		}
	}

	const loopback = "http://127.0.0.1:53124/callback"
	if got, ok := wire.ReturnAddress(loopback); !ok || got != (wire.ReturnTo{URL: loopback, To: "dsh"}) {
		t.Errorf("loopback: %+v %v", got, ok)
	}
	for _, uri := range []string{
		"http://127.0.0.1/callback",
		"https://127.0.0.1:53124/callback",
		"http://localhost:53124/callback",
		"http://[::1]:53124/callback",
		"http://127.0.0.1:53124@evil.example/callback",
		"http://user:pass@127.0.0.1:53124/callback",
		"http://127.0.0.1.evil.example:53124/callback",
		"http://127.0.0.2:53124/callback",
	} {
		if got, ok := wire.ReturnAddress(uri); ok {
			t.Errorf("accepted look-alike %q as %+v", uri, got)
		}
	}
}

// A model's id is the upstream model's own name, cut to what DSH and the
// gateway take (ADR 0080).
func TestModelIDOf(t *testing.T) {
	for upstream, want := range map[string]string{
		"deepseek-v4-pro":             "deepseek-v4-pro",
		"moonshotai/Kimi-K3":          "Kimi-K3",
		"accounts/fw/models/qwen3:8b": "qwen3:8b",
		"GLM 5 (preview)":             "GLM-5-preview",
		"-._x":                        "x",
		"\u6a21\u578b":                "model",
		"":                            "model",
		strings.Repeat("a", 70):       strings.Repeat("a", 64),
	} {
		if got := wire.ModelIDOf(upstream); got != want {
			t.Errorf("ModelIDOf(%q) = %q, want %q", upstream, got, want)
		}
	}
}

func TestHandleOf(t *testing.T) {
	s := func(v string) *string { return &v }
	for _, c := range []struct {
		email, name *string
		want        string
	}{
		{s("Kerwin.Li+dsh@example.com"), s("Kerwin"), "kerwin-li-dsh"},
		{nil, s("Wei Zhang"), "wei-zhang"},
		{s("a@x.io"), s("Ann"), "ann"},
		{s("admin@x.io"), nil, ""},
		{nil, s("\u5f20\u4f1f"), ""},
		{s("_" + strings.Repeat("b", 40) + "@x.io"), nil, strings.Repeat("b", 28)},
		{nil, nil, ""},
	} {
		if got := wire.HandleOf(c.email, c.name); got != c.want {
			t.Errorf("HandleOf(%v, %v) = %q, want %q", c.email, c.name, got, c.want)
		}
	}
	for h, ok := range map[string]bool{
		"kerwin": true, "w2": true, "a_b-c": true, strings.Repeat("x", 32): true,
		"k": false, "-kerwin": false, "kerwin_": false, "Kerwin": false, "ker win": false,
		strings.Repeat("x", 33): false, "everyone": false, "admin": false,
	} {
		if wire.IsHandle(h) != ok {
			t.Errorf("IsHandle(%q) = %v", h, !ok)
		}
	}
}
