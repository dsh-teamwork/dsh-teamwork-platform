package team

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"sort"
	"time"

	"entgo.io/ent/dialect/sql"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactmember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgedocument"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespace"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespacemember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loop"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopevent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/loopparticipant"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

const activityPageSize = 20

type MemberActivityItem struct {
	ID       string    `json:"id"`
	Kind     string    `json:"kind"`
	TargetID string    `json:"targetId"`
	Title    string    `json:"title"`
	Action   string    `json:"action"`
	At       time.Time `json:"at"`
}

type MemberActivityPage struct {
	Items      []MemberActivityItem `json:"items"`
	NextCursor *string              `json:"nextCursor"`
}

type activityCursor struct {
	At       time.Time
	Kind, ID string
}

func parseActivityCursor(raw string) (activityCursor, error) {
	var c activityCursor
	if raw == "" {
		return c, nil
	}
	if len(raw) <= 512 {
		b, err := base64.RawURLEncoding.DecodeString(raw)
		if err == nil && json.Unmarshal(b, &c) == nil && !c.At.IsZero() && len(c.ID) > 0 && len(c.ID) <= 64 && (c.Kind == "loop" || c.Kind == "document" || c.Kind == "artifact") {
			return c, nil
		}
	}
	var issues wire.Issues
	issues.Add("Expected a member activity cursor", "cursor")
	return activityCursor{}, issues.Err()
}

type activityRow struct {
	ID, Title, Target, Action string
	At                        time.Time
	Number                    int
}

// MemberActivity selects only attributable, committed events on resources both members may open
// now. Visibility is applied before each bounded seek, never to a pre-truncated list of events.
func (s *Service) MemberActivity(ctx context.Context, viewer, teamID, actor, raw string) (MemberActivityPage, error) {
	out := MemberActivityPage{Items: []MemberActivityItem{}}
	readers := []string{viewer}
	if viewer != actor {
		readers = append(readers, actor)
	}
	for _, u := range readers {
		if _, err := s.RequireMembership(ctx, u, teamID, false); err != nil {
			return out, err
		}
	}
	c, err := parseActivityCursor(raw)
	if err != nil {
		return out, err
	}
	for _, kind := range []string{"artifact", "document", "loop"} {
		var rows []activityRow
		modify := func(q *sql.Selector) {
			d := sql.Dialect(q.Dialect())
			var target, scope *sql.SelectTable
			var ref string
			switch kind {
			case "loop":
				target = d.Table(loop.Table)
				ref = loopevent.FieldLoopID
			case "document":
				target = d.Table(knowledgedocument.Table)
				ref = knowledgeversion.FieldDocumentID
			case "artifact":
				target = d.Table(artifact.Table)
				ref = teamactivity.FieldSubjectID
			}
			q.Join(target).On(q.C(ref), target.C("id")).Where(sql.EQ(target.C("team_id"), teamID))
			if kind == "document" {
				scope = d.Table(knowledgespace.Table)
				q.Join(scope).On(target.C("space_id"), scope.C("id")).Where(sql.IsNull(scope.C(knowledgespace.FieldNotesMembershipID))).Where(sql.EQ(scope.C("team_id"), teamID))
			}
			for _, u := range readers {
				m := d.Table(membership.Table)
				q.Join(m).On(target.C("team_id"), m.C("team_id")).Where(sql.EQ(m.C("user_id"), u))
				can := []*sql.Predicate{sql.EQ(m.C("role"), membership.RoleAdmin)}
				named := func(table, field, id string) *sql.Predicate {
					t := d.Table(table)
					return sql.Exists(d.Select(t.C("id")).From(t).Where(sql.And(sql.ColumnsEQ(t.C(field), id), sql.EQ(t.C("user_id"), u))))
				}
				switch kind {
				case "loop":
					can = append(can, sql.EQ(target.C("audience"), loop.AudienceEveryone), named(loopparticipant.Table, "loop_id", target.C("id")))
				case "document":
					can = append(can, sql.EQ(scope.C("created_by"), u), sql.EQ(scope.C("reading"), knowledgespace.ReadingTeam), named(knowledgespacemember.Table, "space_id", scope.C("id")))
				case "artifact":
					can = append(can, sql.EQ(target.C("owner_id"), u), sql.EQ(target.C("sharing"), artifact.SharingTeam), sql.And(sql.EQ(target.C("sharing"), artifact.SharingMembers), named(artifactmember.Table, "artifact_id", target.C("id"))))
				}
				q.Where(sql.Or(can...))
			}
			at, id := q.C("created_at"), q.C("id")
			if !c.At.IsZero() {
				p := sql.LT(at, c.At)
				switch {
				case kind < c.Kind:
					p = sql.LTE(at, c.At)
				case kind == c.Kind:
					p = sql.Or(p, sql.And(sql.EQ(at, c.At), sql.LT(id, c.ID)))
				}
				q.Where(p)
			}
			q.Select(id, target.C("title"))
			q.AppendSelectAs(at, "at")
			q.AppendSelectAs(target.C("id"), "target")
			switch kind {
			case "document":
				q.AppendSelectAs(q.C("number"), "number")
			case "artifact":
				q.AppendSelectAs(q.C("action"), "action")
			case "loop":
				q.AppendSelectAs(q.C("type"), "action")
			}
			q.OrderBy(sql.Desc(at), sql.Desc(id)).Limit(activityPageSize + 1)
		}
		switch kind {
		case "loop":
			err = s.DB.LoopEvent.Query().Where(loopevent.TeamID(teamID), loopevent.UserID(actor), loopevent.TypeIn(loopevent.TypeOpened, loopevent.TypeClaimed, loopevent.TypeReplied, loopevent.TypeFollowedUp, loopevent.TypeForwarded, loopevent.TypeDeclined, loopevent.TypeCompleted)).Modify(modify).Scan(ctx, &rows)
		case "document":
			err = s.DB.KnowledgeVersion.Query().Where(knowledgeversion.AuthorID(actor)).Modify(modify).Scan(ctx, &rows)
		case "artifact":
			err = s.DB.TeamActivity.Query().Where(teamactivity.TeamID(teamID), teamactivity.UserID(actor), teamactivity.SubjectEQ(teamactivity.SubjectArtifact), teamactivity.ActionIn(teamactivity.ActionRenamed, teamactivity.ActionSharing, teamactivity.ActionDeleted, teamactivity.ActionRestored)).Modify(modify).Scan(ctx, &rows)
		}
		if err != nil {
			return out, err
		}
		for _, r := range rows {
			if kind == "document" {
				r.Action = "updated"
				if r.Number == 1 {
					r.Action = "created"
				}
			}
			out.Items = append(out.Items, MemberActivityItem{ID: r.ID, Kind: kind, TargetID: r.Target, Title: r.Title, Action: r.Action, At: r.At.UTC()})
		}
	}
	// Preserve each database's native identifier collation for ties within a source.
	sort.SliceStable(out.Items, func(i, j int) bool {
		a, b := out.Items[i], out.Items[j]
		if a.At.Equal(b.At) {
			return a.Kind > b.Kind
		}
		return a.At.After(b.At)
	})
	if len(out.Items) > activityPageSize {
		out.Items = out.Items[:activityPageSize]
		last := out.Items[activityPageSize-1]
		b, err := json.Marshal(activityCursor{last.At, last.Kind, last.ID})
		if err != nil {
			return out, err
		}
		s := base64.RawURLEncoding.EncodeToString(b)
		out.NextCursor = &s
	}
	for i := range out.Items {
		out.Items[i].ID = out.Items[i].Kind + ":" + out.Items[i].ID
	}
	return out, nil
}
