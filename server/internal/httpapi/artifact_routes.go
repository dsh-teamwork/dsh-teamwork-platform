package httpapi

import (
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/artifacts"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// artifactCaller is who an artifacts route answers: a member, and where the
// request came from, which a change records (ADR 0090).
func (s *Server) artifactCaller(r *http.Request, c *caller) (artifacts.Caller, error) {
	o, err := s.origin(r, c)
	return artifacts.Caller{UserID: c.user.ID, TeamID: c.team, Origin: o}, err
}

func (s *Server) createArtifact(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	out, err := s.Artifacts.Create(r.Context(), ac, r.PathValue("teamId"), r)
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusCreated, out)
	return nil
}

func (s *Server) addArtifactVersion(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	out, err := s.Artifacts.AddVersion(r.Context(), ac, r.PathValue("teamId"), r.PathValue("id"), r)
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusCreated, out)
	return nil
}

func (s *Server) listArtifacts(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	q := r.URL.Query()
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	out, err := s.Artifacts.List(r.Context(), ac, r.PathValue("teamId"), q.Get("list"), q.Get("before"))
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, out)
	return nil
}

func (s *Server) getArtifact(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	out, err := s.Artifacts.Get(r.Context(), ac, r.PathValue("teamId"), r.PathValue("id"))
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, out)
	return nil
}

// viewArtifact mints a view address for a person: the console, the app or a
// member's plugin.
func (s *Server) viewArtifact(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	who := ac
	n, err := strconv.Atoi(r.PathValue("n"))
	if err != nil || n < 1 {
		return wire.E(http.StatusNotFound, "artifact_not_found")
	}
	out, err := s.Artifacts.View(r.Context(), who, r.PathValue("teamId"), r.PathValue("id"), n)
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, out)
	return nil
}

// contentHost sends a request for CONTENT_URL's host, where it is not
// APP_URL's, to the artifacts alone (docs/tech/artifacts.md, "The view address"):
// /a/, the page runtime at /_rt/, a robots.txt refusing every crawler, and 404 for anything else. It
// is the host the server listens as, not one a request may name freely: any
// other host goes on to the site, which serves no artifact.
func (s *Server) contentHost(next http.Handler) http.Handler {
	content, app := s.Config.ContentURL, s.Config.AppURL
	if s.Artifacts == nil || content == "" || content == app {
		return next
	}
	u, err := url.Parse(content)
	if err != nil {
		return next
	}
	host := u.Host
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.EqualFold(r.Host, host) {
			next.ServeHTTP(w, r)
			return
		}
		switch {
		case (r.Method == http.MethodGet || r.Method == http.MethodHead) && strings.HasPrefix(r.URL.Path, "/a/"):
			s.Artifacts.Serve(w, r, app)
		case (r.Method == http.MethodGet || r.Method == http.MethodHead) && strings.HasPrefix(r.URL.Path, "/_rt/"):
			s.Artifacts.ServeRuntime(w, r, app)
		case r.Method == http.MethodGet && r.URL.Path == "/robots.txt":
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Write([]byte("User-agent: *\nDisallow: /\n"))
		default:
			artifacts.Headers(w.Header(), app, "")
			http.NotFound(w, r)
		}
	})
}

// siteArtifacts is /a/ and /_rt/ on APP_URL's host: the artifacts and their
// runtime where CONTENT_URL is APP_URL, and a 404 where they have a host of
// their own.
func (s *Server) siteArtifacts(w http.ResponseWriter, r *http.Request) {
	if s.Config.ContentURL != "" && s.Config.ContentURL != s.Config.AppURL {
		http.NotFound(w, r)
		return
	}
	if strings.HasPrefix(r.URL.Path, "/_rt/") {
		s.Artifacts.ServeRuntime(w, r, s.Config.AppURL)
		return
	}
	s.Artifacts.Serve(w, r, s.Config.AppURL)
}

func (s *Server) renameArtifact(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	var in struct {
		Title string `json:"title"`
	}
	if err := decode(r, &in); err != nil {
		return err
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	if err := s.Artifacts.Rename(r.Context(), ac, r.PathValue("teamId"), r.PathValue("id"), in.Title); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Server) shareArtifact(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	var in artifacts.Sharing
	if err := decode(r, &in); err != nil {
		return err
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	if err := s.Artifacts.SetSharing(r.Context(), ac, r.PathValue("teamId"), r.PathValue("id"), in); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Server) restoreArtifact(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	n, err := strconv.Atoi(r.PathValue("n"))
	if err != nil || n < 1 {
		return wire.E(http.StatusNotFound, "artifact_not_found")
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	out, err := s.Artifacts.Restore(r.Context(), ac, r.PathValue("teamId"), r.PathValue("id"), n)
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusCreated, out)
	return nil
}

func (s *Server) archiveArtifact(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	ac, err := s.artifactCaller(r, c)
	if err != nil {
		return err
	}
	if err := s.Artifacts.Archive(r.Context(), ac, r.PathValue("teamId"), r.PathValue("id")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// artifactRoute answers with what run returns, never stored by a cache; nil
// is 204.
func (s *Server) artifactRoute(status int, run func(*http.Request, artifacts.Caller) (any, error)) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		c, err := s.requirePlugin(r)
		if err != nil {
			return err
		}
		ac, err := s.artifactCaller(r, c)
		if err != nil {
			return err
		}
		out, err := run(r, ac)
		if err != nil {
			return err
		}
		noStore(w)
		if out == nil {
			w.WriteHeader(http.StatusNoContent)
			return nil
		}
		writeJSON(w, status, out)
		return nil
	}
}
