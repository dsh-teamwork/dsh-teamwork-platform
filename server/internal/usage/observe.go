package usage

import (
	"bytes"
	"encoding/json"
	"math"
	"strconv"
)

// ObservationLimit bounds retained bytes independently of the amount streamed.
// An oversized or malformed frame stays unmeasured, never a zero-token success.
const ObservationLimit = 4 << 20

// Observation is what a response said about itself, plus the local estimate
// available when its supplier report is absent or incomplete. Cost is the
// upstream's own price for the call, verbatim, when it states one
// (OpenRouter's usage.cost, in US dollars); it is never a reason to accept
// the tokens.
type Observation struct {
	Tokens      Tokens
	Estimate    Tokens
	Cost        string `json:",omitempty"`
	Known       bool
	HasEstimate bool
	Complete    bool
	Invalid     bool
	ID          string
}

// Observer receives the same byte slices forwarded to the client. It stores at
// most one JSON body/SSE frame and token facts, never conversation content.
type Observer struct {
	stream      bool
	outputBytes int64
	line        []byte
	data        []byte
	result      Observation
	done        bool
	// last is whether the latest frame carried the usage: a stream that closes
	// cleanly right after it has said everything it bills, [DONE] or not.
	last bool
}

func NewObserver(stream bool, estimatedInput int64) *Observer {
	o := &Observer{stream: stream}
	o.result.Estimate.Input = estimatedInput
	o.result.HasEstimate = estimatedInput > 0
	return o
}

// EstimateRequestTokens is a deliberately conservative text fallback, not a
// provider tokenizer. Three UTF-8 bytes per token approximates non-ASCII text
// closely and overestimates ordinary ASCII; the request's JSON syntax counts
// too. No request content is retained by the usage service.
func EstimateRequestTokens(payload []byte) int64 { return estimatedTextTokens(int64(len(payload))) }

func estimatedTextTokens(bytes int64) int64 {
	if bytes <= 0 {
		return 0
	}
	return 1 + (bytes+2)/3
}

func (o *Observer) Write(p []byte) {
	if o.result.Invalid {
		return
	}
	if !o.stream {
		if len(o.data)+len(p) > ObservationLimit {
			o.invalid()
			return
		}
		o.data = append(o.data, p...)
		return
	}
	for _, c := range p {
		if c == '\n' {
			o.lineEnd()
			o.line = o.line[:0]
		} else {
			if len(o.line)+len(o.data) >= ObservationLimit {
				o.invalid()
				return
			}
			o.line = append(o.line, c)
		}
		if o.result.Invalid {
			return
		}
	}
}

func (o *Observer) invalid() {
	o.result.Invalid = true
	o.result.Known = false
	o.line, o.data = nil, nil
}

func (o *Observer) lineEnd() {
	line := bytes.TrimSuffix(o.line, []byte{'\r'})
	if len(line) == 0 {
		o.event()
		return
	}
	if bytes.HasPrefix(line, []byte("data:")) {
		data := bytes.TrimPrefix(line[5:], []byte{' '})
		o.data = append(o.data, data...)
		o.data = append(o.data, '\n')
	}
}

func (o *Observer) event() {
	data := bytes.TrimSpace(o.data)
	if len(data) == 0 {
		return
	}
	if o.done {
		o.invalid()
		return
	}
	if bytes.Equal(data, []byte("[DONE]")) {
		o.done = true
	} else {
		known := o.result.Known
		o.decode(data)
		o.last = o.result.Known && !known
	}
	o.data = o.data[:0]
}

// Finish requires transport EOF and, for SSE, the terminal marker or the usage
// as the last frame to call the supplier report complete: MiniMax ends a stream
// on its usage frame, with no [DONE]. An incomplete report can still supply
// observed tokens for an explicit automatic estimate.
func (o *Observer) Finish(eof bool) Observation {
	if !o.stream && eof && !o.result.Invalid {
		o.decode(o.data)
	}
	o.result.Complete = eof && !o.result.Invalid && (!o.stream || o.done || o.last)
	o.result.Estimate.Output = estimatedTextTokens(o.outputBytes)
	o.result.HasEstimate = o.result.Estimate.Input > 0 || o.result.Estimate.Output > 0
	return o.result
}

type outputMessage struct {
	Content          json.RawMessage `json:"content"`
	ReasoningContent json.RawMessage `json:"reasoning_content"`
	Reasoning        json.RawMessage `json:"reasoning"`
	ReasoningText    json.RawMessage `json:"reasoning_text"`
	ReasoningDetails json.RawMessage `json:"reasoning_details"`
	ToolCalls        []struct {
		Function struct {
			Name      json.RawMessage `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		} `json:"function"`
	} `json:"tool_calls"`
}

type outputChoice struct {
	Delta   *outputMessage `json:"delta"`
	Message *outputMessage `json:"message"`
}

func (o *Observer) observeOutput(choices []outputChoice) {
	for _, choice := range choices {
		message := choice.Delta
		if message == nil {
			message = choice.Message
		}
		if message == nil {
			continue
		}
		for _, raw := range []json.RawMessage{message.Content, message.ReasoningContent, message.Reasoning, message.ReasoningText, message.ReasoningDetails} {
			o.observeText(raw)
		}
		for _, call := range message.ToolCalls {
			o.observeText(call.Function.Name)
			o.observeText(call.Function.Arguments)
		}
	}
}

func (o *Observer) observeText(raw json.RawMessage) {
	if len(raw) == 0 || bytes.Equal(raw, []byte("null")) {
		return
	}
	var text string
	if json.Unmarshal(raw, &text) == nil {
		o.outputBytes += int64(len([]byte(text)))
		return
	}
	// Content and reasoning details may be arrays of text parts. Ignore other
	// parts here; trusted route bounds remain responsible for billable media.
	var parts []struct {
		Text json.RawMessage `json:"text"`
	}
	if json.Unmarshal(raw, &parts) == nil {
		for _, part := range parts {
			o.observeText(part.Text)
		}
	}
}

func (o *Observer) decode(data []byte) {
	var frame struct {
		ID      string          `json:"id"`
		Usage   json.RawMessage `json:"usage"`
		Error   json.RawMessage `json:"error"`
		Choices []outputChoice  `json:"choices"`
	}
	if json.Unmarshal(data, &frame) != nil || len(frame.Error) > 0 && string(frame.Error) != "null" {
		o.invalid()
		return
	}
	o.observeOutput(frame.Choices)
	if frame.ID != "" {
		if len(frame.ID) > 200 || o.result.ID != "" && o.result.ID != frame.ID {
			o.invalid()
			return
		}
		o.result.ID = frame.ID
	}
	if len(frame.Usage) == 0 || bytes.Equal(frame.Usage, []byte("null")) {
		return
	}
	var raw struct {
		Input  *int64       `json:"prompt_tokens"`
		Output *int64       `json:"completion_tokens"`
		Total  *int64       `json:"total_tokens"`
		Hit    *int64       `json:"prompt_cache_hit_tokens"`
		Miss   *int64       `json:"prompt_cache_miss_tokens"`
		Cost   *json.Number `json:"cost"`
		Prompt struct {
			Cached *int64 `json:"cached_tokens"`
			// OpenRouter reports cache writes here, beside the reads.
			Written *int64 `json:"cache_write_tokens"`
		} `json:"prompt_tokens_details"`
		Completion struct {
			Reasoning *int64 `json:"reasoning_tokens"`
		} `json:"completion_tokens_details"`
	}
	if json.Unmarshal(frame.Usage, &raw) != nil || raw.Input == nil || raw.Output == nil {
		o.invalid()
		return
	}
	t := Tokens{Input: *raw.Input, Output: *raw.Output}
	if raw.Hit != nil {
		t.CacheRead = *raw.Hit
	}
	if raw.Prompt.Cached != nil {
		if raw.Hit != nil && *raw.Hit != *raw.Prompt.Cached {
			o.invalid()
			return
		}
		t.CacheRead = *raw.Prompt.Cached
	}
	if raw.Prompt.Written != nil {
		t.CacheWrite = *raw.Prompt.Written
	}
	if raw.Completion.Reasoning != nil {
		t.Reasoning = *raw.Completion.Reasoning
	}
	cost := ""
	if raw.Cost != nil {
		f, err := strconv.ParseFloat(raw.Cost.String(), 64)
		if err != nil || f < 0 || math.IsInf(f, 0) || len(*raw.Cost) > 40 {
			o.invalid()
			return
		}
		cost = raw.Cost.String()
	}
	if !t.Valid() || raw.Total != nil && *raw.Total != t.Input+t.Output || raw.Miss != nil && *raw.Miss != t.Input-t.CacheRead {
		o.invalid()
		return
	}
	if o.result.Known && (o.result.Tokens != t || o.result.Cost != cost) {
		o.invalid()
		return
	}
	o.result.Tokens, o.result.Cost, o.result.Known = t, cost, true
}
