package httpapi

import (
	"net/http"
	"strconv"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/loops"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// loopRoutes registers the loops' routes (docs/tech/loops.md). Each answers
// a member through any credential, and records where the request came from
// on what it writes (ADR 0090); what an agent may do is internal/loops'.
func (s *Server) loopRoutes(get, post func(string, handler), write func(string, string, handler)) {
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
			if status == http.StatusNoContent {
				w.WriteHeader(status)
				return nil
			}
			writeJSON(w, status, out)
			return nil
		}
	}
	team := func(r *http.Request) string { return r.PathValue("teamId") }

	get("/api/teams/{teamId}/loops", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		q := r.URL.Query()
		offset := 0
		if q.Has("offset") {
			n, err := strconv.ParseUint(q.Get("offset"), 10, 31)
			if err != nil {
				return nil, wire.E(http.StatusBadRequest, "invalid_request")
			}
			offset = int(n)
		}
		if q.Has("subject") && (q.Get("subject") == "" || len(q["subject"]) != 1) {
			return nil, wire.E(http.StatusBadRequest, "invalid_request")
		}
		return l.List(r.Context(), c, team(r), q.Get("box"), q.Get("q"), q.Get("subject"), offset)
	}))
	post("/api/teams/{teamId}/loops", route(201, func(r *http.Request, c loops.Caller) (any, error) {
		var in loops.Input
		if err := decode(r, &in); err != nil {
			return nil, err
		}
		return l.Open(r.Context(), c, team(r), in)
	}))
	post("/api/teams/{teamId}/loops/read", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		var in loops.Sentence
		if err := decode(r, &in); err != nil {
			return nil, err
		}
		return l.Read(r.Context(), c, team(r), in)
	}))
	get("/api/teams/{teamId}/loops/{id}", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		return l.Get(r.Context(), c, team(r), r.PathValue("id"))
	}))
	post("/api/teams/{teamId}/loops/{id}/guidance", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		return l.Guide(r.Context(), c, team(r), r.PathValue("id"))
	}))
	for _, action := range []string{"archive", "restore"} {
		post("/api/teams/{teamId}/loops/{id}/"+action, route(204, func(r *http.Request, c loops.Caller) (any, error) {
			return nil, l.Manage(r.Context(), c, team(r), r.PathValue("id"), action, "")
		}))
	}
	write("DELETE", "/api/teams/{teamId}/loops/{id}", route(204, func(r *http.Request, c loops.Caller) (any, error) {
		return nil, l.Manage(r.Context(), c, team(r), r.PathValue("id"), "delete", r.URL.Query().Get("revision"))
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

	get("/api/teams/{teamId}/loop-drafts", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		return l.ListDrafts(r.Context(), c, team(r))
	}))
	post("/api/teams/{teamId}/loop-drafts", route(201, func(r *http.Request, c loops.Caller) (any, error) {
		var in loops.DraftInput
		if err := decode(r, &in); err != nil {
			return nil, err
		}
		return l.CreateDraft(r.Context(), c, team(r), in)
	}))
	write("PUT", "/api/teams/{teamId}/loop-drafts/{id}", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		var in loops.Input
		if err := decode(r, &in); err != nil {
			return nil, err
		}
		return l.UpdateDraft(r.Context(), c, team(r), r.PathValue("id"), in)
	}))
	write("DELETE", "/api/teams/{teamId}/loop-drafts/{id}", route(204, func(r *http.Request, c loops.Caller) (any, error) {
		return nil, l.DeleteDraft(r.Context(), c, team(r), r.PathValue("id"))
	}))
	post("/api/teams/{teamId}/loop-drafts/{id}/send", route(200, func(r *http.Request, c loops.Caller) (any, error) {
		return l.SendDraft(r.Context(), c, team(r), r.PathValue("id"))
	}))
}
