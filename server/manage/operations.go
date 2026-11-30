package manage

import (
	"errors"
	"net/http"
	"time"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
)

// operationsWindow is the shared UTC window for the community and its editions.
func operationsWindow(r *http.Request) (edition.ActivityWindow, *apiError) {
	now := time.Now().UTC()
	from, to := r.URL.Query().Get("from"), r.URL.Query().Get("to")
	if from == "" && to == "" {
		from = now.AddDate(0, 0, -29).Format(time.DateOnly)
	}
	window, field := edition.ParseActivityWindow(from, to, now)
	switch field {
	case "from", "to":
		return edition.ActivityWindow{}, invalid(field, "YYYY-MM-DD")
	case "range":
		return edition.ActivityWindow{}, invalid(field, "1 to 93 UTC days, ending no later than today")
	default:
		return window, nil
	}
}

// getOperationsOverview is the community's account/team/model operations day.
// Commercial, hosted Cloud, search and other edition fields are deliberately
// absent, not empty cards.
func getOperationsOverview(a *api, w http.ResponseWriter, r *http.Request, _ actor) error {
	now := time.Now().UTC()
	date := r.URL.Query().Get("date")
	if date == "" {
		date = now.Format(time.DateOnly)
	}
	window, field := edition.ParseActivityWindow(date, date, now)
	if field != "" {
		return invalid("date", "YYYY-MM-DD, no later than today")
	}
	if a.host.Activity == nil || a.host.ActivityInsights == nil {
		return errors.New("operations overview is not available")
	}
	activity, err := a.host.Activity(r.Context(), window)
	if err != nil {
		return err
	}
	insights, err := a.host.ActivityInsights(r.Context(), window)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"activity": activity, "partial": window.End.After(now), "collaboration": insights.Collaboration,
		"reliability": insights.Reliability, "budgets": map[string]int{"budgetSuspensions": insights.BudgetSuspensions},
		"coverage": insights.Coverage,
	})
	return nil
}

func getTokens(a *api, w http.ResponseWriter, r *http.Request, _ actor) error {
	window, invalidWindow := operationsWindow(r)
	if invalidWindow != nil {
		return invalidWindow
	}
	if a.host.TokenReport == nil {
		return errors.New("token report host is not available")
	}
	q := r.URL.Query()
	route, provider, model := q.Get("route"), q.Get("provider"), q.Get("model")
	if route != "" && route != "byok" && route != "hosted" && route != "other" {
		return invalid("route", "byok, hosted or other")
	}
	if utf8.RuneCountInString(provider) > 100 {
		return invalid("provider", "at most 100 characters")
	}
	if utf8.RuneCountInString(model) > 100 {
		return invalid("model", "at most 100 characters")
	}
	report, err := a.host.TokenReport(r.Context(), window, edition.TokenReportFilter{Route: route, Provider: provider, Model: model})
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, report)
	return nil
}

// getDSH is the community's current and daily personal-computer report. An
// edition may replace this route to add its own aggregate inventory snapshots.
func getDSH(a *api, w http.ResponseWriter, r *http.Request, _ actor) error {
	window, invalidWindow := operationsWindow(r)
	if invalidWindow != nil {
		return invalidWindow
	}
	if a.host.DSHReport == nil {
		return errors.New("DSH report host is not available")
	}
	report, err := a.host.DSHReport(r.Context(), window)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, struct {
		From    string    `json:"from"`
		To      string    `json:"to"`
		AsOf    time.Time `json:"asOf"`
		Partial bool      `json:"partial"`
		edition.DSHActivityReport
	}{
		From: window.Start.Format(time.DateOnly), To: window.End.AddDate(0, 0, -1).Format(time.DateOnly),
		AsOf: window.AsOf, Partial: window.End.After(window.AsOf), DSHActivityReport: report,
	})
	return nil
}
