package manage

import (
	"context"
	"errors"
	"math"
	"sort"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/predicate"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
)

// TokenReport reads the existing usage facts once, retaining every empty date
// and bounding only the model leaderboard. A selected model still gets its full
// daily series without returning a day/model matrix for the whole catalogue.
func TokenReport(db *ent.Client) func(context.Context, edition.ActivityWindow, edition.TokenReportFilter) (edition.TokenActivityReport, error) {
	return func(ctx context.Context, window edition.ActivityWindow, filter edition.TokenReportFilter) (edition.TokenActivityReport, error) {
		ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		return tokenReport(ctx, db, window, filter)
	}
}

type tokenModelKey struct{ route, provider, model string }

func tokenRoute(owner string) string {
	switch owner {
	case "":
		return "byok"
	case "billing":
		return "hosted"
	default:
		return "other"
	}
}

func addTokens(t *edition.TokenTotals, row *ent.UsageRequest) error {
	t.Admitted++
	if row.State == usagerequest.StateEstimated {
		t.Estimated++
	}
	if row.ErrorCode != "" {
		t.Errored++
	} else if row.State == usagerequest.StateSettled {
		t.Succeeded++
	}
	if row.InputTokens == nil || row.OutputTokens == nil {
		t.CallsMissingTokens++
	} else {
		t.CallsWithTokens++
	}
	for _, pair := range []struct {
		total *int64
		value *int64
	}{
		{&t.InputTokens, row.InputTokens}, {&t.OutputTokens, row.OutputTokens},
		{&t.CacheReadTokens, row.CacheReadTokens}, {&t.CacheWriteTokens, row.CacheWriteTokens},
		{&t.ReasoningTokens, row.ReasoningTokens},
	} {
		if !addActivityTokens(pair.total, pair.value) {
			return edition.ErrAmount
		}
	}
	return nil
}

func finishTokens(t *edition.TokenTotals) error {
	if t.InputTokens > math.MaxInt64-t.OutputTokens {
		return edition.ErrAmount
	}
	t.TotalTokens = t.InputTokens + t.OutputTokens
	return nil
}

func tokenReport(ctx context.Context, db *ent.Client, window edition.ActivityWindow, filter edition.TokenReportFilter, scope ...predicate.UsageRequest) (edition.TokenActivityReport, error) {
	if filter.Route != "" && filter.Route != "byok" && filter.Route != "hosted" && filter.Route != "other" {
		return edition.TokenActivityReport{}, errors.New("invalid token route")
	}
	out := edition.TokenActivityReport{
		From: window.Start.Format(time.DateOnly), To: window.End.AddDate(0, 0, -1).Format(time.DateOnly),
		AsOf: window.AsOf, Partial: window.End.After(window.AsOf), Days: []edition.TokenDay{},
		ByRoute: []edition.TokenRoute{}, ByModel: []edition.TokenModel{},
		Coverage: map[string]string{"tokens": "observed_admitted_calls", "dates": "admission_utc_day"},
	}
	dayIndex := map[string]int{}
	for day := window.Start; day.Before(window.End); day = day.AddDate(0, 0, 1) {
		date := day.Format(time.DateOnly)
		dayIndex[date] = len(out.Days)
		out.Days = append(out.Days, edition.TokenDay{Date: date})
	}
	routeOrder := []string{"byok", "hosted", "other"}
	if filter.Route != "" {
		routeOrder = []string{filter.Route}
	}
	routes := map[string]*edition.TokenTotals{}
	for _, route := range routeOrder {
		routes[route] = &edition.TokenTotals{}
	}
	models := map[tokenModelKey]*edition.TokenTotals{}
	cursor := ""
	for {
		query := db.UsageRequest.Query().Where(
			usagerequest.IDGT(cursor), usagerequest.MeterEQ(""),
			usagerequest.CreatedAtGTE(window.Start), usagerequest.CreatedAtLT(window.End),
		).Where(scope...)
		switch filter.Route {
		case "":
		case "byok":
			query = query.Where(usagerequest.RouteOwnerEQ(""))
		case "hosted":
			query = query.Where(usagerequest.RouteOwnerEQ("billing"))
		case "other":
			query = query.Where(usagerequest.RouteOwnerNotIn("", "billing"))
		}
		if filter.Provider != "" {
			query = query.Where(usagerequest.ProviderEQ(filter.Provider))
		}
		if filter.Model != "" {
			query = query.Where(usagerequest.ModelEQ(filter.Model))
		}
		rows, err := query.Select(
			usagerequest.FieldID, usagerequest.FieldCreatedAt, usagerequest.FieldRouteOwner,
			usagerequest.FieldProvider, usagerequest.FieldModel, usagerequest.FieldState,
			usagerequest.FieldErrorCode, usagerequest.FieldInputTokens, usagerequest.FieldOutputTokens,
			usagerequest.FieldCacheReadTokens, usagerequest.FieldCacheWriteTokens, usagerequest.FieldReasoningTokens,
		).Order(ent.Asc(usagerequest.FieldID)).Limit(500).All(ctx)
		if err != nil {
			return edition.TokenActivityReport{}, err
		}
		for _, row := range rows {
			cursor = row.ID
			route := tokenRoute(row.RouteOwner)
			key := tokenModelKey{route: route, provider: row.Provider, model: row.Model}
			model := models[key]
			if model == nil {
				model = &edition.TokenTotals{}
				models[key] = model
			}
			day := &out.Days[dayIndex[row.CreatedAt.UTC().Format(time.DateOnly)]].Totals
			for _, totals := range []*edition.TokenTotals{&out.Totals, routes[route], model, day} {
				if err := addTokens(totals, row); err != nil {
					return edition.TokenActivityReport{}, err
				}
			}
		}
		if len(rows) < 500 {
			break
		}
	}
	if err := finishTokens(&out.Totals); err != nil {
		return edition.TokenActivityReport{}, err
	}
	for _, route := range routeOrder {
		totals := routes[route]
		if totals == nil {
			return edition.TokenActivityReport{}, edition.ErrAmount
		}
		if err := finishTokens(totals); err != nil {
			return edition.TokenActivityReport{}, err
		}
		out.ByRoute = append(out.ByRoute, edition.TokenRoute{Route: route, Totals: *totals})
	}
	for i := range out.Days {
		if err := finishTokens(&out.Days[i].Totals); err != nil {
			return edition.TokenActivityReport{}, err
		}
	}
	keys := make([]tokenModelKey, 0, len(models))
	for key := range models {
		keys = append(keys, key)
	}
	for _, key := range keys {
		if err := finishTokens(models[key]); err != nil {
			return edition.TokenActivityReport{}, err
		}
	}
	sort.Slice(keys, func(i, j int) bool {
		a, b := models[keys[i]], models[keys[j]]
		if a.TotalTokens != b.TotalTokens {
			return a.TotalTokens > b.TotalTokens
		}
		if a.Admitted != b.Admitted {
			return a.Admitted > b.Admitted
		}
		if keys[i].provider != keys[j].provider {
			return keys[i].provider < keys[j].provider
		}
		if keys[i].model != keys[j].model {
			return keys[i].model < keys[j].model
		}
		return keys[i].route < keys[j].route
	})
	out.TruncatedModels = len(keys) > 50
	for _, key := range keys[:min(50, len(keys))] {
		out.ByModel = append(out.ByModel, edition.TokenModel{
			Route: key.route, Provider: key.provider, Model: key.model, Totals: *models[key],
		})
	}
	return out, nil
}
