package httpapi

import (
	"net/http"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/loops"
)

// loopRoutes registers the loops' routes (docs/tech/loops.md). Each answers
// a member through any credential, and records where the request came from
// on what it writes (ADR 0090); what an agent may do is internal/loops'.
func (s *Server) loopRoutes(get, post func(string, handler)) {
	l := s.Loops
	route := func(status int, run func(*http.Request, loops.Caller) (any, error)) handler {
		return func(w http.ResponseWriter, r *http.Request) error {
			c, err := s.requirePlugin(r)
			if err != nil {
				return err
			}
			o, err := s.origin(r, c)
			if err != nil {
				return err
			}
			out, err := run(r, loops.Caller{UserID: c.user.ID, TeamID: c.team, Origin: o})
			if err != nil {
				return err
			}
			noStore(w)
			writeJSON(w, status, out)
			return nil
		}
	}
	team := func(r *http.Request) string { return r.PathValue("teamId") }

	get("/api/teams/{teamId}/loops", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		return l.List(r.Context(), c, team(r), r.URL.Query().Get("box"))
	}))
	post("/api/teams/{teamId}/loops", route(201, func(r *http.Request, c loops.Caller) (any, error) {
		var in loops.Input
		if err := decode(r, &in); err != nil {
			return nil, err
		}
		return l.Open(r.Context(), c, team(r), in)
	}))
	get("/api/teams/{teamId}/loops/{id}", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		return l.Get(r.Context(), c, team(r), r.PathValue("id"))
	}))
	post("/api/teams/{teamId}/loops/{id}/{action}", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		var in loops.Step
		if r.ContentLength != 0 {
			if err := decode(r, &in); err != nil {
				return nil, err
			}
		}
		return l.Act(r.Context(), c, team(r), r.PathValue("id"), r.PathValue("action"), in)
	}))
}
