package manage

import (
	"context"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
)

type teamMetricDay struct {
	Date     string `json:"date"`
	Value    int    `json:"value"`
	Activity int    `json:"activity"`
}
type teamMetric struct {
	Kind    string          `json:"kind"`
	Current int             `json:"current"`
	Days    []teamMetricDay `json:"days"`
}

// All SQL fragments are fixed by the route, never supplied by the caller.
type metricSource struct{ kind, inventory, live, creations, activity string }

func teamMetrics(view string) func(*api, http.ResponseWriter, *http.Request, actor) error {
	return func(a *api, w http.ResponseWriter, r *http.Request, _ actor) error {
		window, bad := operationsWindow(r)
		if bad != nil {
			return bad
		}
		ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
		defer cancel()
		sources := []metricSource{
			{"documents", "knowledge_documents", "deleted_at IS NULL", "knowledge_documents WHERE 1=1", "knowledge_versions WHERE number > 1"},
			{"pages", "artifacts", "deleted_at IS NULL AND sharing <> 'private'", "artifacts WHERE 1=1", "artifact_versions WHERE number > 1"},
			{"loops", "loops", "archived_at IS NULL", "loops WHERE 1=1", "loop_events WHERE type = 'completed'"},
		}
		if view == "resources" {
			sources = nil
			for _, kind := range []string{"preset", "plugin", "skill", "mcp"} {
				filter := "kind = '" + kind + "'"
				sources = append(sources, metricSource{kind, "team_configs", filter + " AND NOT asset_archived AND NOT asset_owner_withdrawn", "team_configs WHERE " + filter, "config_revisions WHERE version > 1 AND " + filter})
			}
		}
		rows := make([]teamMetric, 0, len(sources))
		for _, source := range sources {
			row, err := readTeamMetric(ctx, a.host, window, source)
			if err != nil {
				return err
			}
			rows = append(rows, row)
		}
		writeJSON(w, http.StatusOK, map[string]any{"sections": rows})
		return nil
	}
}

func readTeamMetric(ctx context.Context, h edition.Host, window edition.ActivityWindow, source metricSource) (teamMetric, error) {
	m := teamMetric{Kind: source.kind}
	if err := h.DB.QueryRowContext(ctx, "SELECT COUNT(*) FROM "+source.inventory+" WHERE "+source.live).Scan(&m.Current); err != nil {
		return m, err
	}
	index := map[string]int{}
	for d := window.Start; d.Before(window.End); d = d.AddDate(0, 0, 1) {
		date := d.Format(time.DateOnly)
		index[date] = len(m.Days)
		m.Days = append(m.Days, teamMetricDay{Date: date})
	}
	day, bounds := "substr(created_at, 1, 10)", "created_at >= ? AND created_at < ?"
	switch h.Dialect {
	case "postgres":
		day = "to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')"
		bounds = "created_at >= $1 AND created_at < $2"
	case "mysql":
		day = "DATE_FORMAT(created_at, '%Y-%m-%d')"
	}
	for i, from := range []string{source.creations, source.activity} {
		rows, err := h.DB.QueryContext(ctx, "SELECT "+day+", COUNT(*) FROM "+from+" AND "+bounds+" GROUP BY 1", window.Start, window.End)
		if err != nil {
			return m, err
		}
		for rows.Next() {
			var date string
			var n int
			if err := rows.Scan(&date, &n); err != nil {
				rows.Close()
				return m, err
			}
			if j, ok := index[date]; ok {
				if i == 0 {
					m.Days[j].Value = n
				} else {
					m.Days[j].Activity = n
				}
			}
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return m, err
		}
	}
	return m, nil
}
