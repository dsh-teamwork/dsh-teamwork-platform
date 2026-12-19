package httpapi

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/artifacts"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/loops"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Only actions (including edition actions) can leave a module. Looking at
// information advances a separate mark for each area, never an action.
type TeamAttention struct {
	TeamID  string `json:"teamId"`
	Actions struct {
		Loops        int `json:"loops"`
		Proposals    int `json:"proposals"`
		JoinRequests int `json:"joinRequests"`
	} `json:"actions"`
	Fresh struct {
		ArtifactShares    team.Fresh `json:"artifactShares"`
		KnowledgeMentions team.Fresh `json:"knowledgeMentions"`
		KnowledgeEdits    team.Fresh `json:"knowledgeEdits"`
	} `json:"fresh"`
	Extensions map[string]int `json:"extensions"`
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
		a := TeamAttention{TeamID: t.ID, Extensions: make(map[string]int)}
		admin := t.Role == "admin"
		seen, err := s.Team.Seen(ctx, c.user.ID, t.ID)
		if err != nil {
			return err
		}
		if s.Loops != nil {
			if a.Actions.Loops, err = s.Loops.Waiting(ctx, loops.Caller{UserID: c.user.ID, Origin: person}, t.ID); err != nil {
				return err
			}
		}
		if s.Knowledge != nil {
			k, err := s.Knowledge.Attention(ctx, knowledge.Caller{UserID: c.user.ID, Origin: person}, t.ID, seen["knowledgeMentions"], seen["knowledgeEdits"])
			if err != nil {
				return err
			}
			a.Actions.Proposals = k.ToDecide
			a.Fresh.KnowledgeMentions = k.Mentions.Since(seen["knowledgeMentions"])
			a.Fresh.KnowledgeEdits = k.Edits.Since(seen["knowledgeEdits"])
		}
		if s.Artifacts != nil {
			if a.Fresh.ArtifactShares, err = s.Artifacts.Fresh(ctx, artifacts.Caller{UserID: c.user.ID, Origin: person}, t.ID, seen["artifactShares"]); err != nil {
				return err
			}
			a.Fresh.ArtifactShares = a.Fresh.ArtifactShares.Since(seen["artifactShares"])
		}
		if admin {
			if a.Actions.JoinRequests, err = s.Team.PendingJoinRequests(ctx, t.ID); err != nil {
				return err
			}
		}
		out.Teams = append(out.Teams, a)
	}
	if len(out.Teams) > 0 && len(s.AttentionReaders) > 0 {
		ids := make([]string, len(out.Teams))
		for i, a := range out.Teams {
			ids[i] = a.TeamID
		}
		for path, read := range s.AttentionReaders {
			counts, err := read(ctx, c.user.ID, ids, !c.bearer || c.app)
			if err != nil {
				return err
			}
			for _, a := range out.Teams {
				if n := counts[a.TeamID]; n > 0 {
					a.Extensions[path] = n
				}
			}
		}
	}
	noStore(w)
	writeJSON(w, http.StatusOK, out)
	return nil
}

// SeenInput is POST /api/teams/{teamId}/seen's body: the area looked at, and
// the through the attention it showed gave for it.
type SeenInput struct {
	Area       string          `json:"area"`
	Through    string          `json:"through"`
	DocumentID json.RawMessage `json:"documentId"`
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
	// Only omission means the entire area. An empty or null id must never clear other documents.
	if in.DocumentID != nil {
		var id string
		at, err := time.Parse(time.RFC3339Nano, in.Through)
		if err != nil || s.Knowledge == nil || in.Area != "knowledgeMentions" || json.Unmarshal(in.DocumentID, &id) != nil || id == "" {
			return wire.E(http.StatusBadRequest, "invalid_request")
		}
		person := knowledge.Caller{UserID: c.user.ID, Origin: origin.Origin{Actor: origin.Person}}
		if err := s.Knowledge.ReadMention(r.Context(), person, r.PathValue("teamId"), id, at); err != nil {
			return err
		}
	} else if err := s.Team.MarkSeen(r.Context(), c.user.ID, r.PathValue("teamId"), in.Area, in.Through); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
