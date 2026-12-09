package httpapi

import (
	"net/http"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/artifacts"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/loops"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
)

// TeamAttention is what waits on a person in one team, for the amber dots
// every client draws (docs/tech/architecture.md, "Attention"). The counts
// last until the thing is dealt with; the Fresh areas until the person looks.
type TeamAttention struct {
	TeamID string `json:"teamId"`
	// Loops waiting on them and not put off, and their drafts.
	Loops int `json:"loops"`
	// Proposals they may decide that someone else made.
	Proposals int `json:"proposals"`
	// Windows they see near their limit.
	Usage int `json:"usage"`
	// For an admin: applications to join, and the overview's problems
	// (unpriced models, failed budget mail, windows near their limit).
	JoinRequests int `json:"joinRequests"`
	Overview     int `json:"overview"`
	// Artifacts shared with them, and knowledge that mentions them or that
	// another member's agent saved into a space they own, changed since they
	// last looked.
	Artifacts team.Fresh `json:"artifacts"`
	Knowledge team.Fresh `json:"knowledge"`
}

// Attention is GET /api/attention's answer: every team the caller is in.
type Attention struct {
	Teams []TeamAttention `json:"teams"`
}

func (s *Server) attention(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	ctx := r.Context()
	teams, err := s.Team.TeamsOf(ctx, c.user.ID)
	if err != nil {
		return err
	}
	// Reading what waits on somebody acts for nobody: the origin is the
	// person's whatever client asks.
	person := origin.Origin{Actor: origin.Person}
	out := Attention{Teams: make([]TeamAttention, 0, len(teams))}
	for _, t := range teams {
		a := TeamAttention{TeamID: t.ID}
		admin := t.Role == "admin"
		seen, err := s.Team.Seen(ctx, c.user.ID, t.ID)
		if err != nil {
			return err
		}
		if s.Loops != nil {
			if a.Loops, err = s.Loops.Waiting(ctx, loops.Caller{UserID: c.user.ID, Origin: person}, t.ID); err != nil {
				return err
			}
		}
		if s.Knowledge != nil {
			k, err := s.Knowledge.Attention(ctx, knowledge.Caller{UserID: c.user.ID, Origin: person}, t.ID, seen["knowledge"])
			if err != nil {
				return err
			}
			a.Proposals, a.Knowledge = k.ToDecide, k.New.Since(seen["knowledge"])
		}
		if s.Artifacts != nil {
			if a.Artifacts, err = s.Artifacts.Fresh(ctx, artifacts.Caller{UserID: c.user.ID, Origin: person}, t.ID, seen["artifacts"]); err != nil {
				return err
			}
			a.Artifacts = a.Artifacts.Since(seen["artifacts"])
		}
		alerts, err := s.Usage.Alerts(ctx, t.ID, c.user.ID, admin)
		if err != nil {
			return err
		}
		a.Usage, a.Overview = alerts.Own, alerts.Team
		if admin {
			if a.JoinRequests, err = s.Team.PendingJoinRequests(ctx, t.ID); err != nil {
				return err
			}
		}
		out.Teams = append(out.Teams, a)
	}
	noStore(w)
	writeJSON(w, http.StatusOK, out)
	return nil
}

// SeenInput is POST /api/teams/{teamId}/seen's body: the area looked at, and
// the through the attention it showed gave for it.
type SeenInput struct {
	Area    string `json:"area"`
	Through string `json:"through"`
}

func (s *Server) markSeen(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in SeenInput
	if err := decode(r, &in); err != nil {
		return err
	}
	if err := s.Team.MarkSeen(r.Context(), c.user.ID, r.PathValue("teamId"), in.Area, in.Through); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
