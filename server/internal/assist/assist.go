// Package assist is the platform's own model (ADR 0094): an OpenAI-compatible
// Chat Completions endpoint the operator configures, which writes what the
// product itself offers, such as a loop's one-line brief. It is the
// platform's, not a team's: it never goes through the gateway, never reads a
// team's provider or key, and nothing it spends counts as a team's usage.
// Off when it is not configured; what it would have written is then null.
package assist

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Model is the configured endpoint: Base is its address without the
// /chat/completions path, Name the model it asks for.
type Model struct {
	Base   string
	Key    string
	Name   string
	Client *http.Client
}

// FromEnv is the model PLATFORM_MODEL_URL, PLATFORM_MODEL_KEY and
// PLATFORM_MODEL name, nil when none is set, and an error when only some are.
func FromEnv(env func(string) string) (*Model, error) {
	get := func(k string) string { return strings.TrimSpace(env(k)) }
	base, key, name := strings.TrimRight(get("PLATFORM_MODEL_URL"), "/"), get("PLATFORM_MODEL_KEY"), get("PLATFORM_MODEL")
	if base == "" && key == "" && name == "" {
		return nil, nil
	}
	if base == "" || key == "" || name == "" {
		return nil, errors.New("the platform model needs PLATFORM_MODEL_URL, PLATFORM_MODEL_KEY and PLATFORM_MODEL")
	}
	u, err := url.Parse(base)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return nil, errors.New("PLATFORM_MODEL_URL must be an http(s) address, such as https://api.deepseek.com")
	}
	return &Model{Base: base, Key: key, Name: name, Client: &http.Client{Timeout: 60 * time.Second}}, nil
}

// maxAnswer bounds what is read of an answer: a brief or a summary is short.
const maxAnswer = 1 << 20

// Complete asks the model once and answers its text. With asJSON it asks for
// a JSON object, which the caller still validates field by field.
func (m *Model) Complete(ctx context.Context, system, user string, asJSON bool) (string, error) {
	req := map[string]any{
		"model":       m.Name,
		"messages":    []map[string]string{{"role": "system", "content": system}, {"role": "user", "content": user}},
		"temperature": 0.2,
		"max_tokens":  800,
		"stream":      false,
	}
	if asJSON {
		req["response_format"] = map[string]string{"type": "json_object"}
	}
	body, err := json.Marshal(req)
	if err != nil {
		return "", err
	}
	r, err := http.NewRequestWithContext(ctx, http.MethodPost, m.Base+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Authorization", "Bearer "+m.Key)
	res, err := m.Client.Do(r)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxAnswer))
	if err != nil {
		return "", err
	}
	// The status only: an upstream's error body may repeat what was sent.
	if res.StatusCode/100 != 2 {
		return "", fmt.Errorf("platform model: status %d", res.StatusCode)
	}
	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &out); err != nil || len(out.Choices) == 0 {
		return "", errors.New("platform model: an answer with no choices")
	}
	return strings.TrimSpace(out.Choices[0].Message.Content), nil
}
