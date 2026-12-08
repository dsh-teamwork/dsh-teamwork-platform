package httpapi

import (
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/web"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
	"net/http"
	"strconv"
)

func pageOffset(r *http.Request) (int, error) {
	v := r.URL.Query().Get("offset")
	if v == "" {
		return 0, nil
	}
	n, e := strconv.Atoi(v)
	if e != nil || n < 0 || n > 1000000 {
		return 0, wire.E(400, "invalid_request")
	}
	return n, nil
}
func (s *Server) listSubmissions(w http.ResponseWriter, r *http.Request) error {
	c, e := s.requireUser(r)
	if e != nil {
		return e
	}
	offset, e := pageOffset(r)
	if e != nil {
		return e
	}
	rows, e := s.Team.ListSubmissions(r.Context(), c.user.ID, r.PathValue("teamId"), offset, r.URL.Query().Get("state"), r.URL.Query().Get("mine") == "true")
	if e != nil {
		return e
	}
	noStore(w)
	writeJSON(w, 200, rows)
	return nil
}
func (s *Server) getSubmission(w http.ResponseWriter, r *http.Request) error {
	c, e := s.requireUser(r)
	if e != nil {
		return e
	}
	row, e := s.Team.SubmissionDetail(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id"))
	if e != nil {
		return e
	}
	noStore(w)
	writeJSON(w, 200, row)
	return nil
}

func (s *Server) catalogue(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	host, err := s.Team.HostOfGrant(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return err
	}
	result, err := s.Team.Catalogue(r.Context(), c.user.ID, r.PathValue("teamId"), host)
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, result)
	return nil
}

// starter is the starter set in the reader's language (team.Starter).
func (s *Server) starter(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	profile := ""
	if c.user.Locale != nil {
		profile = *c.user.Locale
	}
	items, err := s.Team.Starter(r.Context(), c.user.ID, r.PathValue("teamId"), web.ViewerLocale(r, profile))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, items)
	return nil
}

// install and uninstall are a DSH plugin changing what its own computer has
// (docs/adr/0098-installs-are-per-computer.md): the computer is the relay host
// recorded for the caller's sign-in, so a browser, the app or a plugin not yet
// on the relay names none and is refused with host_unknown.
func (s *Server) install(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in team.InstallInput
	if err := decode(r, &in); err != nil {
		return err
	}
	host, err := s.Team.HostOfGrant(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return err
	}
	if err := s.Team.InstallOn(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("configId"), host, in); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) uninstall(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	host, err := s.Team.HostOfGrant(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return err
	}
	if err := s.Team.Uninstall(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("configId"), host); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) recommend(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in struct {
		Version int `json:"version"`
	}
	if err := decode(r, &in); err != nil {
		return err
	}
	if err := s.Team.Recommend(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("configId"), in.Version); err != nil {
		return err
	}
	return noContent(w)
}
