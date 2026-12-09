package manage

import (
	"context"
	"fmt"
	"sort"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgedocument"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopevent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
)

func weekStart(day time.Time) time.Time {
	return day.AddDate(0, 0, -((int(day.Weekday()) + 6) % 7))
}

// ActivityInsights exposes daily collaboration and reliability without exposing user or team IDs.
func ActivityInsights(db *ent.Client) func(context.Context, edition.ActivityWindow) (edition.ActivityInsights, error) {
	return func(ctx context.Context, window edition.ActivityWindow) (edition.ActivityInsights, error) {
		ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		return activityInsights(ctx, db, window)
	}
}

func activityInsights(ctx context.Context, db *ent.Client, window edition.ActivityWindow) (edition.ActivityInsights, error) {
	day, end := window.Start, window.End
	week := weekStart(day)
	weekEnd := week.AddDate(0, 0, 7)
	weekComplete := !weekEnd.After(window.AsOf)
	previousWeek, priorWeek := week.AddDate(0, 0, -7), week.AddDate(0, 0, -14)
	cohortDate, trailingDate := day.AddDate(0, 0, -7), day.AddDate(0, 0, -6)
	cohort, err := db.Team.Query().Where(team.CreatedAtGTE(cohortDate), team.CreatedAtLT(cohortDate.AddDate(0, 0, 1))).IDs(ctx)
	if err != nil {
		return edition.ActivityInsights{}, err
	}
	activation := make(map[string]bool, len(cohort))
	for _, id := range cohort {
		activation[id] = false
	}
	type activeDay struct {
		teams, users map[string]struct{}
	}
	var daily [7]activeDay
	for i := range daily {
		daily[i] = activeDay{teams: map[string]struct{}{}, users: map[string]struct{}{}}
	}
	trailingTeams, trailingUsers := map[string]struct{}{}, map[string]struct{}{}
	previous, prior := map[string]struct{}{}, map[string]struct{}{}
	firstCollaborator := map[string]string{}
	collaborating := map[string]struct{}{}
	errorsByCode := map[string]int{}
	spans := []int64{}
	upper := end
	if weekComplete {
		upper = weekEnd
	}
	cursor := ""
	for {
		rows, err := db.UsageRequest.Query().Where(usagerequest.IDGT(cursor), usagerequest.MeterEQ(""),
			usagerequest.CreatedAtGTE(priorWeek), usagerequest.CreatedAtLT(upper)).
			Select(usagerequest.FieldID, usagerequest.FieldCreatedAt, usagerequest.FieldFinishedAt, usagerequest.FieldTeamID,
				usagerequest.FieldUserID, usagerequest.FieldState, usagerequest.FieldErrorCode).
			Order(ent.Asc(usagerequest.FieldID)).Limit(500).All(ctx)
		if err != nil {
			return edition.ActivityInsights{}, err
		}
		for _, row := range rows {
			cursor = row.ID
			at, teamID, userID := row.CreatedAt, row.TeamID, row.UserID
			onDay := !at.Before(day) && at.Before(end)
			if onDay {
				if row.FinishedAt != nil {
					spans = append(spans, row.FinishedAt.Sub(at).Milliseconds())
				}
				if row.ErrorCode != "" {
					errorsByCode[row.ErrorCode]++
				}
			}
			if row.State != usagerequest.StateSettled || row.ErrorCode != "" {
				continue
			}
			if !at.Before(trailingDate) && at.Before(end) {
				bucket := &daily[int(at.Sub(trailingDate)/(24*time.Hour))]
				trailingTeams[teamID], bucket.teams[teamID] = struct{}{}, struct{}{}
				// A gateway key belongs to a team but does not identify a person.
				if userID != "" {
					trailingUsers[userID], bucket.users[userID] = struct{}{}, struct{}{}
				}
			}
			if _, ok := activation[teamID]; ok && !at.Before(cohortDate) && at.Before(day) {
				activation[teamID] = true
			}
			switch {
			case at.Before(previousWeek):
				prior[teamID] = struct{}{}
			case at.Before(week):
				previous[teamID] = struct{}{}
			case weekComplete && userID != "":
				if first, ok := firstCollaborator[teamID]; !ok {
					firstCollaborator[teamID] = userID
				} else if first != userID {
					collaborating[teamID] = struct{}{}
				}
			}
		}
		if len(rows) < 500 {
			break
		}
	}

	coverage := map[string]string{"serverSpan": "server_span_not_upstream_latency"}
	var collaboratingTeams any
	if weekComplete {
		collaboratingTeams = len(collaborating)
	} else {
		coverage["collaboratingTeams"] = "week_incomplete"
	}
	var activated, retained int
	for _, ok := range activation {
		if ok {
			activated++
		}
	}
	for id := range prior {
		if _, ok := previous[id]; ok {
			retained++
		}
	}
	var overruns []struct {
		TeamID   string `json:"team_id"`
		Provider string `json:"provider"`
		Model    string `json:"model"`
	}
	if err := db.UsageRequest.Query().Where(usagerequest.MeterEQ(""), usagerequest.CreatedAtGTE(day), usagerequest.CreatedAtLT(end), usagerequest.ErrorCodeIn("usage_bound_exceeded", "usage_amount_overflow")).
		GroupBy(usagerequest.FieldTeamID, usagerequest.FieldProvider, usagerequest.FieldModel).Scan(ctx, &overruns); err != nil {
		return edition.ActivityInsights{}, err
	}

	sort.Slice(spans, func(i, j int) bool { return spans[i] < spans[j] })
	var p50, p95 any
	if n := len(spans); n != 0 {
		p50, p95 = spans[(n-1)/2], spans[n-1-n/20]
	}
	type errorCount struct {
		Code  string `json:"code"`
		Count int    `json:"count"`
	}
	counts := make([]errorCount, 0, len(errorsByCode))
	for code, count := range errorsByCode {
		counts = append(counts, errorCount{code, count})
	}
	sort.Slice(counts, func(i, j int) bool {
		if counts[i].Count == counts[j].Count {
			return counts[i].Code < counts[j].Code
		}
		return counts[i].Count > counts[j].Count
	})
	limit, otherErrors := min(20, len(counts)), 0
	for _, entry := range counts[limit:] {
		otherErrors += entry.Count
	}
	days := make([]map[string]any, len(daily))
	for i, bucket := range daily {
		days[i] = map[string]any{"date": trailingDate.AddDate(0, 0, i).Format(time.DateOnly), "activeTeams": len(bucket.teams), "activeUsers": len(bucket.users)}
	}
	selected := daily[len(daily)-1]
	workspaceUsage, err := workspaceActivity(ctx, db, day, end, "")
	if err != nil {
		return edition.ActivityInsights{}, err
	}
	return edition.ActivityInsights{
		Collaboration: map[string]any{
			"collaboratingTeams": collaboratingTeams, "activeTeams": len(selected.teams), "activeUsers": len(selected.users), "days": days,
			"trailing7d":     map[string]int{"activeTeams": len(trailingTeams), "activeUsers": len(trailingUsers)},
			"workspaceUsage": workspaceUsage,
			"activation":     map[string]int{"teams": len(cohort), "activated": activated},
			"retention":      map[string]int{"priorActive": len(prior), "retained": retained},
		},
		Reliability: map[string]any{
			"serverSpanMs": map[string]any{"samples": len(spans), "p50": p50, "p95": p95},
			"errors":       map[string]any{"byCode": counts[:limit], "other": otherErrors},
		},
		BudgetOverruns: len(overruns),
		Coverage:       coverage,
	}, nil
}

// workspaceActivity counts retained writes and current inventory, not page views.
func workspaceActivity(ctx context.Context, db *ent.Client, start, end time.Time, teamID string) (map[string]int, error) {
	versions := db.KnowledgeVersion.Query().Where(knowledgeversion.CreatedAtGTE(start), knowledgeversion.CreatedAtLT(end))
	loops := db.LoopEvent.Query().Where(loopevent.CreatedAtGTE(start), loopevent.CreatedAtLT(end))
	pages := db.ArtifactVersion.Query().Where(artifactversion.CreatedAtGTE(start), artifactversion.CreatedAtLT(end))
	documents := db.KnowledgeDocument.Query().Where(knowledgedocument.DeletedAtIsNil())
	shared := db.Artifact.Query().Where(artifact.DeletedAtIsNil(), artifact.SharingIn(artifact.SharingMembers, artifact.SharingTeam))
	if teamID != "" {
		documents.Where(knowledgedocument.TeamIDEQ(teamID))
		shared.Where(artifact.TeamIDEQ(teamID))
		loops.Where(loopevent.TeamIDEQ(teamID))
		versions.Where(matchRelated(knowledgeversion.FieldDocumentID, knowledgedocument.Table, knowledgedocument.FieldID, knowledgedocument.FieldTeamID, teamID))
		pages.Where(matchRelated(artifactversion.FieldArtifactID, artifact.Table, artifact.FieldID, artifact.FieldTeamID, teamID))
	}
	queries := []struct {
		key   string
		count func(context.Context) (int, error)
	}{
		{"knowledgeDocuments", documents.Count},
		{"knowledgeCreated", versions.Clone().Where(knowledgeversion.NumberEQ(1)).Count},
		{"knowledgeUpdates", versions.Where(knowledgeversion.NumberGT(1)).Count},
		{"loopsOpened", loops.Clone().Where(loopevent.TypeEQ(loopevent.TypeOpened)).Count},
		{"loopsCompleted", loops.Clone().Where(loopevent.TypeEQ(loopevent.TypeCompleted)).Count},
		{"loopReplies", loops.Where(loopevent.TypeEQ(loopevent.TypeReplied)).Count},
		{"pagesShared", shared.Count},
		{"pagesPublished", pages.Clone().Where(artifactversion.NumberEQ(1)).Count},
		{"pageUpdates", pages.Where(artifactversion.NumberGT(1)).Count},
	}
	counts := make(map[string]int, len(queries))
	for _, q := range queries {
		n, err := q.count(ctx)
		if err != nil {
			return nil, fmt.Errorf("count workspace activity %s: %w", q.key, err)
		}
		counts[q.key] = n
	}
	return counts, nil
}
