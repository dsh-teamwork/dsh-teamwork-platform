package manage_test

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"math"
	"strings"
	"testing"
	"time"

	entsql "entgo.io/ent/dialect/sql"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition/editiontest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopevent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/manage"
)

func reportEach(t *testing.T, f func(*testing.T, *editiontest.Instance, *ent.Client)) {
	t.Helper()
	editiontest.Each(t, nil, editiontest.Options{}, func(t *testing.T, in *editiontest.Instance) {
		dialectName := in.Dialect
		if dialectName == "sqlite" {
			dialectName = "sqlite3"
		}
		client := ent.NewClient(ent.Driver(entsql.OpenDB(dialectName, in.SQL)))
		f(t, in, client)
	})
}

func usageRow(t *testing.T, ctx context.Context, db *ent.Client, id string, at time.Time, owner, provider, model string, state usagerequest.State, code string, input, output *int64) {
	t.Helper()
	db.UsageRequest.Create().SetID(id).SetCreatedAt(at).SetTeamID("team-private").SetUserID("user-private").
		SetConfigID("").SetProvider(provider).SetModel(model).SetStream(false).
		SetState(state).SetRouteOwner(owner).SetErrorCode(code).SetNillableInputTokens(input).SetNillableOutputTokens(output).
		SetCacheReadTokens(4).SetCacheWriteTokens(2).SetReasoningTokens(2).ExecX(ctx)
}

func intPointer(value int64) *int64 { return &value }

func TestActivityInsightsDailyMembersAndBudgetScope(t *testing.T) {
	reportEach(t, func(t *testing.T, _ *editiontest.Instance, db *ent.Client) {
		ctx := t.Context()
		day := time.Date(2026, 1, 11, 0, 0, 0, 0, time.UTC)
		end := day.AddDate(0, 0, 1)
		usageRow(t, ctx, db, "member-today", day.Add(time.Hour), "", "p", "m", usagerequest.StateSettled, "", nil, nil)
		usageRow(t, ctx, db, "member-yesterday", day.Add(-time.Hour), "", "p", "m", usagerequest.StateSettled, "", nil, nil)
		db.UsageRequest.Create().SetID("gateway").SetCreatedAt(day.Add(time.Hour)).SetTeamID("team-private").SetUserID("").
			SetGatewayKeyID("key-private").SetConfigID("").SetProvider("p").SetModel("m").SetStream(false).SetState(usagerequest.StateSettled).ExecX(ctx)
		usageRow(t, ctx, db, "limit-today", day.Add(time.Hour), "", "p", "m", usagerequest.StateSettled, "usage_bound_exceeded", nil, nil)
		usageRow(t, ctx, db, "limit-today-same-route", day.Add(2*time.Hour), "", "p", "m", usagerequest.StateSettled, "usage_bound_exceeded", nil, nil)
		usageRow(t, ctx, db, "limit-yesterday", day.Add(-time.Hour), "", "p", "older", usagerequest.StateSettled, "usage_bound_exceeded", nil, nil)

		got, err := manage.ActivityInsights(db)(ctx, edition.ActivityWindow{Start: day, End: end, AsOf: end})
		if err != nil {
			t.Fatal(err)
		}
		c := got.Collaboration
		if c["activeUsers"] != 1 || c["activeTeams"] != 1 || c["collaboratingTeams"] != 0 || c["trailing7d"].(map[string]int)["activeUsers"] != 1 {
			t.Fatalf("gateway keys must not count as people; trailing users must be deduplicated: %v", c)
		}
		days := c["days"].([]map[string]any)
		if len(days) != 7 || days[0]["activeUsers"] != 0 || days[5]["activeUsers"] != 1 || days[6]["activeUsers"] != 1 || days[6]["date"] != "2026-01-11" {
			t.Fatalf("unexpected UTC daily buckets: %v", days)
		}
		if got.BudgetOverruns != 1 {
			t.Fatalf("expected one distinct affected route on the selected day, got %d", got.BudgetOverruns)
		}
	})
}

func TestWorkspaceActivityCountsRetainedWritesAndLiveInventory(t *testing.T) {
	reportEach(t, func(t *testing.T, _ *editiontest.Instance, db *ent.Client) {
		ctx := t.Context()
		day := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
		end := day.AddDate(0, 0, 1)
		live := db.KnowledgeDocument.Create().SetTeamID("team").SetSpaceID("space").SetTitle("Live").SetCurrentVersion(2).SaveX(ctx)
		db.KnowledgeDocument.Create().SetTeamID("team").SetSpaceID("space").SetTitle("Deleted").SetCurrentVersion(1).SetDeletedAt(end).ExecX(ctx)
		for i, at := range []time.Time{day, end.Add(-time.Minute), end} {
			db.KnowledgeVersion.Create().SetDocumentID(live.ID).SetNumber(i + 1).SetAuthorID("member").SetText("Private content").SetCreatedAt(at).ExecX(ctx)
		}
		for _, kind := range []loopevent.Type{loopevent.TypeOpened, loopevent.TypeCompleted, loopevent.TypeReplied, loopevent.TypeReplied, loopevent.TypeDeclined} {
			db.LoopEvent.Create().SetTeamID("team").SetLoopID("loop").SetUserID("member").SetType(kind).SetBody("Private reply").SetCreatedAt(day).ExecX(ctx)
		}
		db.LoopEvent.Create().SetTeamID("team").SetLoopID("loop").SetUserID("member").SetType(loopevent.TypeReplied).SetBody("Earlier reply").SetCreatedAt(day.Add(-time.Minute)).ExecX(ctx)
		private := db.Artifact.Create().SetTeamID("team").SetOwnerID("member").SetKind(artifact.KindHTML).SetTitle("Private").SetCurrentVersion(2).SaveX(ctx)
		db.Artifact.Create().SetTeamID("team").SetOwnerID("member").SetKind(artifact.KindHTML).SetSharing(artifact.SharingMembers).SetTitle("Shared").SetCurrentVersion(1).ExecX(ctx)
		db.Artifact.Create().SetTeamID("team").SetOwnerID("member").SetKind(artifact.KindHTML).SetSharing(artifact.SharingTeam).SetTitle("Deleted").SetCurrentVersion(1).SetDeletedAt(end).ExecX(ctx)
		for i := 1; i <= 2; i++ {
			db.ArtifactVersion.Create().SetArtifactID(private.ID).SetNumber(i).SetAuthorID("member").SetSize(1).SetCreatedAt(day).ExecX(ctx)
		}
		got, err := manage.ActivityInsights(db)(ctx, edition.ActivityWindow{Start: day, End: end, AsOf: end})
		if err != nil {
			t.Fatal(err)
		}
		want := map[string]int{
			"knowledgeDocuments": 1, "knowledgeCreated": 1, "knowledgeUpdates": 1,
			"loopsOpened": 1, "loopsCompleted": 1, "loopReplies": 2,
			"pagesShared": 1, "pagesPublished": 1, "pageUpdates": 1,
		}
		if counts, ok := got.Collaboration["workspaceUsage"].(map[string]int); !ok || !maps.Equal(counts, want) {
			t.Fatalf("workspace counts = %v, want %v", counts, want)
		}
	})
}

func TestTokenReportDailyModelsAndCoverage(t *testing.T) {
	reportEach(t, func(t *testing.T, in *editiontest.Instance, db *ent.Client) {
		ctx := context.Background()
		day := time.Date(2026, 1, 10, 0, 0, 0, 0, time.UTC)
		usageRow(t, ctx, db, "a", day.Add(time.Hour), "", "alpha", "shared", usagerequest.StateSettled, "", intPointer(10), intPointer(5))
		usageRow(t, ctx, db, "b", day.Add(2*time.Hour), "billing", "beta", "shared", usagerequest.StateSettled, "", intPointer(20), intPointer(8))
		usageRow(t, ctx, db, "c", day.Add(3*time.Hour), "billing", "gamma", "shared", usagerequest.StatePending, "upstream_unavailable", intPointer(30), intPointer(10))
		usageRow(t, ctx, db, "d", day.Add(4*time.Hour), "custom", "delta", "other-model", usagerequest.StateEstimated, "", intPointer(7), intPointer(3))
		usageRow(t, ctx, db, "e", day.Add(5*time.Hour), "billing", "beta", "missing", usagerequest.StatePending, "", nil, nil)
		usageRow(t, ctx, db, "f", day.AddDate(0, 0, 1).Add(time.Hour), "", "alpha", "shared", usagerequest.StateSettled, "", intPointer(1), intPointer(2))
		db.UsageRequest.Create().SetID("meter").SetCreatedAt(day).SetTeamID("team-private").SetUserID("user-private").
			SetConfigID("").SetProvider("").SetModel("").SetStream(false).
			SetState(usagerequest.StateSettled).SetMeter("cloud.computer").SetInputTokens(100).SetOutputTokens(100).ExecX(ctx)
		window := edition.ActivityWindow{Start: day, End: day.AddDate(0, 0, 2), AsOf: day.AddDate(0, 0, 2).Add(time.Hour)}
		report, err := manage.TokenReport(db)(ctx, window, edition.TokenReportFilter{})
		if err != nil {
			t.Fatal(err)
		}
		total := report.Totals
		if total.Admitted != 6 || total.Succeeded != 3 || total.Errored != 1 || total.Estimated != 1 ||
			total.InputTokens != 68 || total.OutputTokens != 28 || total.TotalTokens != 96 ||
			total.CacheReadTokens != 24 || total.CacheWriteTokens != 12 || total.ReasoningTokens != 12 ||
			total.CallsWithTokens != 5 || total.CallsMissingTokens != 1 {
			t.Fatalf("totals: %+v", total)
		}
		if len(report.Days) != 2 || report.Days[0].Totals.TotalTokens != 93 || report.Days[1].Totals.TotalTokens != 3 ||
			len(report.ByRoute) != 3 || len(report.ByModel) != 5 || report.ByModel[0].Provider != "gamma" || report.Partial {
			t.Fatalf("daily/routes/models: %+v", report)
		}
		byok, err := manage.TokenReport(db)(ctx, window, edition.TokenReportFilter{Route: "byok"})
		if err != nil || byok.Totals.Admitted != 2 || byok.Totals.TotalTokens != 18 || len(byok.ByRoute) != 1 || len(byok.ByModel) != 1 {
			t.Fatalf("BYOK filter: %+v, %v", byok, err)
		}
		gamma, err := manage.TokenReport(db)(ctx, window, edition.TokenReportFilter{Route: "hosted", Provider: "gamma", Model: "shared"})
		if err != nil || gamma.Totals.Admitted != 1 || gamma.Days[0].Totals.TotalTokens != 40 || gamma.Days[1].Totals.Admitted != 0 {
			t.Fatalf("model filter: %+v, %v", gamma, err)
		}
		if _, err := manage.TokenReport(db)(ctx, window, edition.TokenReportFilter{Route: "invalid"}); err == nil {
			t.Fatal("invalid route accepted")
		}
		encoded, _ := json.Marshal(report)
		if strings.Contains(string(encoded), "team-private") || strings.Contains(string(encoded), "user-private") {
			t.Fatalf("private identifiers in report: %s", encoded)
		}
	})
}

func TestTokenReportRejectsOverflow(t *testing.T) {
	reportEach(t, func(t *testing.T, in *editiontest.Instance, db *ent.Client) {
		ctx := context.Background()
		day := time.Date(2026, 1, 10, 0, 0, 0, 0, time.UTC)
		for i, id := range []string{"a", "b"} {
			usageRow(t, ctx, db, id, day.Add(time.Duration(i)*time.Hour), "", "alpha", "model", usagerequest.StateSettled, "", intPointer(math.MaxInt64), intPointer(0))
		}
		_, err := manage.TokenReport(db)(ctx, edition.ActivityWindow{Start: day, End: day.AddDate(0, 0, 1), AsOf: day.AddDate(0, 0, 1)}, edition.TokenReportFilter{})
		if !errors.Is(err, edition.ErrAmount) {
			t.Fatalf("overflow: %v", err)
		}
	})
}

func TestDSHReportPresenceDailyActivityAndHistory(t *testing.T) {
	reportEach(t, func(t *testing.T, in *editiontest.Instance, db *ent.Client) {
		ctx := context.Background()
		day := time.Date(2026, 1, 10, 0, 0, 0, 0, time.UTC)
		asOf := day.AddDate(0, 0, 2).Add(time.Hour)
		newHost := func(id, user, version string, created time.Time, plugin *string, expires time.Time) {
			db.RelayHost.Create().SetID(id).SetUserID(user).SetClientID("client-" + id).SetName("private-name").
				SetDshVersion(version).SetNillablePluginVersion(plugin).SetLastSeenAt(created).SetCreatedAt(created).
				SetPresenceExpiresAt(expires).ExecX(ctx)
		}
		plugin := "0.24.0"
		newHost("host-one", "user-private", "1.0.0", day.Add(time.Hour), &plugin, asOf.Add(time.Minute))
		newHost("host-two", "user-private", "2.0.0", day.AddDate(0, 0, 1), nil, asOf.Add(-time.Minute))
		window := edition.ActivityWindow{Start: day, End: day.AddDate(0, 0, 2), AsOf: asOf}
		for _, host := range []string{"host-one", "host-one", "host-two"} {
			q := db.RelayPairing.Create().SetUserID("user-private").SetHostID(host).SetDeviceName("phone").SetConfirmedAt(day.Add(time.Hour))
			if host == "host-two" {
				q.SetConfirmedAt(day.AddDate(0, 0, 1)).SetRevokedAt(asOf)
			}
			q.ExecX(ctx)
		}
		before, err := manage.DSHReport(db)(ctx, window)
		if err != nil || before.Paired != 1 || before.Days[0].Paired != 1 || before.Days[1].Paired != 2 || before.Registered != 2 || before.Online != 1 || before.Days[0].Active != nil || before.Days[1].NewRegistered != 1 {
			t.Fatalf("before collection: %+v, %v", before, err)
		}
		db.RelayHostCollection.Create().SetID("current").SetCreatedAt(day.Add(12 * time.Hour)).ExecX(ctx)
		for _, row := range []struct {
			host    string
			day     time.Time
			version string
			plugin  *string
		}{{"host-one", day, "1.0.0", &plugin}, {"host-two", day, "2.0.0", nil}, {"host-one", day.AddDate(0, 0, 1), "1.1.0", &plugin}} {
			db.RelayHostDay.Create().SetHostID(row.host).SetDay(row.day).SetFirstSeenAt(row.day).SetLastSeenAt(row.day).
				SetDshVersion(row.version).SetNillablePluginVersion(row.plugin).ExecX(ctx)
		}
		report, err := manage.DSHReport(db)(ctx, window)
		if err != nil || *report.Days[0].Active != 2 || *report.Days[1].Active != 1 ||
			report.Days[0].Coverage != "collection_partial" || report.Days[1].Coverage != "" ||
			len(report.Days[0].DSHVersions) != 2 || report.Days[1].DSHVersions[0].Value != "1.1.0" {
			t.Fatalf("daily activity: %+v, %v", report, err)
		}
		if report.RegisteredPluginVersions[0].Value != "unknown" && report.RegisteredPluginVersions[1].Value != "unknown" {
			t.Fatalf("unknown plugin version missing: %+v", report.RegisteredPluginVersions)
		}
		encoded, _ := json.Marshal(report)
		for _, private := range []string{"host-one", "host-two", "user-private", "private-name", "client-host"} {
			if strings.Contains(string(encoded), private) {
				t.Fatalf("private identifier %q in report: %s", private, encoded)
			}
		}
	})
}
