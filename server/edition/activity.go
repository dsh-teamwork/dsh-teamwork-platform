package edition

import (
	"time"
)

// ActivityWindow is an inclusive range of UTC dates represented by half-open bounds.
type ActivityWindow struct {
	Start, End, AsOf time.Time
}

// ParseActivityWindow returns the invalid query field, or an empty string on success.
func ParseActivityWindow(from, to string, now time.Time) (ActivityWindow, string) {
	now = now.UTC()
	today := now.Truncate(24 * time.Hour)
	last := today
	var err error
	if to != "" {
		last, err = time.Parse(time.DateOnly, to)
		if err != nil {
			return ActivityWindow{}, "to"
		}
	}
	first := last
	if from != "" {
		first, err = time.Parse(time.DateOnly, from)
		if err != nil {
			return ActivityWindow{}, "from"
		}
	}
	end := last.AddDate(0, 0, 1)
	if first.After(last) || last.After(today) || end.Sub(first) > 93*24*time.Hour {
		return ActivityWindow{}, "range"
	}
	return ActivityWindow{Start: first, End: end, AsOf: now}, ""
}

// ActivityInsights holds the open aggregates needed by a daily report.
type ActivityInsights struct {
	Collaboration, Reliability map[string]any
	BudgetOverruns             int
	Coverage                   map[string]string
}

// TokenReportFilter narrows every part of a token report consistently.
type TokenReportFilter struct {
	Route, Provider, Model string
}

// TokenTotals counts admitted model calls and their observed token facts.
type TokenTotals struct {
	Admitted           int64 `json:"admitted"`
	Succeeded          int64 `json:"succeeded"`
	Errored            int64 `json:"errored"`
	Estimated          int64 `json:"estimated"`
	InputTokens        int64 `json:"inputTokens"`
	OutputTokens       int64 `json:"outputTokens"`
	TotalTokens        int64 `json:"totalTokens"`
	CacheReadTokens    int64 `json:"cacheReadTokens"`
	CacheWriteTokens   int64 `json:"cacheWriteTokens"`
	ReasoningTokens    int64 `json:"reasoningTokens"`
	CallsWithTokens    int64 `json:"callsWithTokens"`
	CallsMissingTokens int64 `json:"callsMissingTokens"`
}

type TokenDay struct {
	Date   string      `json:"date"`
	Totals TokenTotals `json:"totals"`
}

type TokenRoute struct {
	Route  string      `json:"route"`
	Totals TokenTotals `json:"totals"`
}

type TokenModel struct {
	Route    string      `json:"route"`
	Provider string      `json:"provider"`
	Model    string      `json:"model"`
	Totals   TokenTotals `json:"totals"`
}

// TokenActivityReport is an aggregate over existing usage rows. Its days are
// admission UTC dates, never settlement or accounting dates.
type TokenActivityReport struct {
	From            string            `json:"from"`
	To              string            `json:"to"`
	AsOf            time.Time         `json:"asOf"`
	Partial         bool              `json:"partial"`
	Totals          TokenTotals       `json:"totals"`
	Days            []TokenDay        `json:"days"`
	ByRoute         []TokenRoute      `json:"byRoute"`
	ByModel         []TokenModel      `json:"byModel"`
	TruncatedModels bool              `json:"truncatedModels"`
	Coverage        map[string]string `json:"coverage"`
}

// DeviceBreakdown is one aggregate version/platform value. Implementations cap
// large cardinalities by folding the tail into "other".
type DeviceBreakdown struct {
	Value string `json:"value"`
	Count int64  `json:"count"`
}

// DSHHostDay has no active count before collection existed. Coverage is
// "collection_partial" on its first day and empty on complete later days.
type DSHHostDay struct {
	Paired          int64             `json:"paired"`
	Date            string            `json:"date"`
	NewRegistered   int64             `json:"newRegistered"`
	Active          *int64            `json:"active"`
	Coverage        string            `json:"coverage,omitempty"`
	DSHVersions     []DeviceBreakdown `json:"dshVersions"`
	PluginVersions  []DeviceBreakdown `json:"pluginVersions"`
	OperatingSystem []DeviceBreakdown `json:"operatingSystems"`
}

// DSHActivityReport contains no account, host, or machine identity.
type DSHActivityReport struct {
	Paired                    int64             `json:"paired"`
	Registered                int64             `json:"registered"`
	Online                    int64             `json:"online"`
	RegisteredDSHVersions     []DeviceBreakdown `json:"registeredDshVersions"`
	RegisteredPluginVersions  []DeviceBreakdown `json:"registeredPluginVersions"`
	RegisteredOperatingSystem []DeviceBreakdown `json:"registeredOperatingSystems"`
	OnlineDSHVersions         []DeviceBreakdown `json:"onlineDshVersions"`
	OnlinePluginVersions      []DeviceBreakdown `json:"onlinePluginVersions"`
	OnlineOperatingSystem     []DeviceBreakdown `json:"onlineOperatingSystems"`
	Days                      []DSHHostDay      `json:"days"`
	CollectionStartedAt       *time.Time        `json:"collectionStartedAt"`
	Coverage                  map[string]string `json:"coverage"`
}
