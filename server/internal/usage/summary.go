package usage

import (
	"context"
	"database/sql"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/budgetnotice"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
)

// SummaryPeriod is how far back a summary counts calls: the usage page's
// default range, so the two agree on what "recent" means.
const SummaryPeriod = 30 * 24 * time.Hour

// Summary is what a team's overview shows about usage and budgets, scoped to
// the caller: an admin sees the team, a member their own calls and the
// limits that apply to them. The counts are of what waits on somebody;
// details stay on the usage and budget pages.
type Summary struct {
	Since string `json:"since"`
	// Model calls in the period.
	Calls int `json:"calls"`
	// Points spent in the period: priced model calls and edition meters.
	Points string `json:"points"`
	// Calls still running whose points are not known yet.
	Unpriced int `json:"unpriced"`
	// Budget mail that could not be delivered (always 0 for a member).
	FailedNotices int         `json:"failedNotices"`
	NearLimit     []LimitView `json:"nearLimit"`
	// UnpricedModels is the team's models no call reaches until a rate is set; empty outside the team's scope.
	UnpricedModels []string     `json:"unpricedModels"`
	Budget         QuotaSummary `json:"budget"`
}

// LimitView is an open budget window at or past a notice threshold.
type LimitView struct {
	Scope     string `json:"scope"`
	SubjectID string `json:"subjectId"`
	Period    string `json:"period"`
	Threshold int    `json:"threshold"`
}

func (s *Service) Summary(ctx context.Context, teamID, userID string, admin bool) (Summary, error) {
	now := s.now()
	f := Filter{TeamID: teamID, Since: now.Add(-SummaryPeriod)}
	if !admin {
		f.UserID = userID
	}
	out := Summary{Since: f.Since.Format(time.RFC3339Nano), NearLimit: []LimitView{}, UnpricedModels: []string{}}
	var err error
	// Calls count model calls only: an edition's metered row (ADR 0036) is no
	// call. Points count everything the period spent, meters included.
	calls := func(q *ent.UsageRequestQuery) *ent.UsageRequestQuery { return q.Where(usagerequest.Meter("")) }
	if out.Calls, err = calls(s.query(f)).Count(ctx); err != nil {
		return out, err
	}
	var sum []struct {
		Sum sql.NullInt64 `json:"sum"`
	}
	if err = s.query(f).Aggregate(ent.Sum(usagerequest.FieldPointUnits)).Scan(ctx, &sum); err != nil {
		return out, err
	}
	var units int64
	if len(sum) == 1 && sum[0].Sum.Valid {
		units = sum[0].Sum.Int64
	}
	out.Points = FormatPoints(units)
	if out.Unpriced, err = calls(s.query(f)).Where(usagerequest.StateEQ(usagerequest.StateRunning), usagerequest.PointUnitsIsNil()).Count(ctx); err != nil {
		return out, err
	}
	if admin {
		if out.UnpricedModels, err = s.UnpricedModels(ctx, teamID); err != nil {
			return out, err
		}
		if out.FailedNotices, err = s.DB.BudgetNotice.Query().Where(budgetnotice.TeamID(teamID), budgetnotice.StateEQ(budgetnotice.StateFailed)).Count(ctx); err != nil {
			return out, err
		}
	}
	rows, windows, err := s.current(ctx, teamID, userID, admin, now)
	if err != nil {
		return out, err
	}
	views := make([]WindowView, 0, len(windows))
	for _, w := range windows {
		views = append(views, windowView(rows, w))
	}
	out.NearLimit = nearLimit(rows, windows)
	out.Budget, err = summarizeQuota(rows, views, userID, now)
	return out, err
}

// nearLimit is each window past a threshold budget mail is sent at, so the
// overview, the dots and the mail agree.
func nearLimit(rows []*ent.BudgetPolicy, windows []*ent.BudgetWindow) []LimitView {
	out := []LimitView{}
	for _, w := range windows {
		policy := windowPolicy(rows, w)
		if policy == nil || !policy.Enabled {
			continue
		}
		if t := crossed(w.SpentUnits, policy.PointLimit); t > 0 {
			out = append(out, LimitView{Scope: string(w.Scope), SubjectID: w.SubjectID, Period: string(w.Period), Threshold: t})
		}
	}
	return out
}

// Alerts is how many of a team's budget and pricing problems wait on the
// caller (docs/tech/architecture.md, "Attention"), the summary's without its
// period's sums: for an admin, the team's unpriced models, failed budget mail
// and windows near their limit; for anyone, the windows a member sees (the
// team's, the providers' and their own) near theirs, as their usage page does.
type Alerts struct {
	Team int
	Own  int
}

func (s *Service) Alerts(ctx context.Context, teamID, userID string, admin bool) (Alerts, error) {
	var out Alerts
	now := s.now()
	rows, windows, err := s.current(ctx, teamID, userID, false, now)
	if err != nil {
		return out, err
	}
	out.Own = len(nearLimit(rows, windows))
	if !admin {
		return out, nil
	}
	unpriced, err := s.UnpricedModels(ctx, teamID)
	if err != nil {
		return out, err
	}
	failed, err := s.DB.BudgetNotice.Query().Where(budgetnotice.TeamID(teamID), budgetnotice.StateEQ(budgetnotice.StateFailed)).Count(ctx)
	if err != nil {
		return out, err
	}
	if rows, windows, err = s.current(ctx, teamID, userID, true, now); err != nil {
		return out, err
	}
	out.Team = len(unpriced) + failed + len(nearLimit(rows, windows))
	return out, nil
}
