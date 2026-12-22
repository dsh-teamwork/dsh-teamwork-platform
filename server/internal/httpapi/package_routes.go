package httpapi

import (
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"net/http"
)

func (s *Server) uploadPackage(w http.ResponseWriter, r *http.Request) error {
	c, e := s.requireUser(r)
	if e != nil {
		return e
	}
	row, e := s.Team.UploadPackage(r.Context(), c.user.ID, r.PathValue("teamId"), r.Body)
	if e != nil {
		return e
	}
	noStore(w)
	writeJSON(w, 200, row)
	return nil
}

// uploadSkill stores a skill's archive for its author to publish (team.UploadSkill).
func (s *Server) uploadSkill(w http.ResponseWriter, r *http.Request) error {
	c, e := s.requireUser(r)
	if e != nil {
		return e
	}
	row, e := s.Team.UploadSkill(r.Context(), c.user.ID, r.PathValue("teamId"), r.Body)
	if e != nil {
		return e
	}
	noStore(w)
	writeJSON(w, http.StatusCreated, row)
	return nil
}

// downloadSkill is a skill archive's bytes, for a member's DSH or the CLI to
// install, and for a computer token of its own team: a closed edition's agent
// reads a recommended skill's archive as its member (edition.Host.TeamSkills).
func (s *Server) downloadSkill(w http.ResponseWriter, r *http.Request) error {
	c, e := s.requirePluginTeam(r)
	if e != nil {
		return e
	}
	row, e := s.Team.SkillArchive(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id"))
	if e != nil {
		return e
	}
	file, e := s.Team.SkillArchiveFile(r.Context(), row)
	if e != nil {
		return e
	}
	defer file.Close()
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", `attachment; filename="skill.tgz"`)
	w.Header().Set("Cache-Control", "private, no-store")
	http.ServeContent(w, r, "skill.tgz", row.CreatedAt, file)
	return nil
}

func (s *Server) packageInfo(w http.ResponseWriter, r *http.Request) error {
	c, e := s.requireUser(r)
	if e != nil {
		return e
	}
	row, e := s.Team.Package(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id"))
	if e != nil {
		return e
	}
	noStore(w)
	writeJSON(w, 200, team.PackageView{ID: row.ID, Package: row.Package, Version: row.Version, SHA256: row.Sha256, Size: row.Size, Files: row.Files, Published: row.Published})
	return nil
}
func (s *Server) downloadPackage(w http.ResponseWriter, r *http.Request) error {
	c, e := s.requireUser(r)
	if e != nil {
		return e
	}
	row, e := s.Team.Package(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id"))
	if e != nil {
		return e
	}
	file, e := s.Team.PackageFile(r.Context(), row)
	if e != nil {
		return e
	}
	defer file.Close()
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", `attachment; filename="plugin.tgz"`)
	w.Header().Set("Cache-Control", "private, no-store")
	http.ServeContent(w, r, "plugin.tgz", row.CreatedAt, file)
	return nil
}
