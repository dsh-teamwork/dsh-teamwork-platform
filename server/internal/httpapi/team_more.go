package httpapi

import (
	"io"
	"net/http"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

func noStore(w http.ResponseWriter) { w.Header().Set("Cache-Control", "no-store") }

func noContent(w http.ResponseWriter) error {
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Server) listTeams(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	teams, err := s.Team.TeamsOf(r.Context(), c.user.ID)
	if err != nil {
		return err
	}
	if c.scope.Listed {
		scoped := teams[:0]
		for _, t := range teams {
			if c.scope.Reaches(t.ID) {
				scoped = append(scoped, t)
			}
		}
		teams = scoped
	}
	noStore(w)
	writeJSON(w, http.StatusOK, teams)
	return nil
}

func (s *Server) getTeam(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePluginTeam(r)
	if err != nil {
		return err
	}
	v, err := s.Team.TeamOf(r.Context(), c.user.ID, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	return s.writeTeam(w, r, c, v)
}

func (s *Server) writeTeam(w http.ResponseWriter, r *http.Request, c *caller, v team.View) error {
	// Keep member email addresses out of scoped agent responses (ADR 0088).
	if c.cli || c.team != "" {
		for i := range v.Members {
			v.Members[i].Email = nil
		}
	}
	// The admin's view carries members' emails (ADR 0088); no cache may hand it to another caller.
	noStore(w)
	a, err := s.teamAccess(r, c, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, struct {
		team.View
		teamAccess
	}{v, a})
	return nil
}

// setTeamName is the admin renaming the team.
func (s *Server) setTeamName(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.TeamName
	if err := decode(r, &in); err != nil {
		return err
	}
	v, err := s.Team.SetTeamName(r.Context(), c.user.ID, r.PathValue("teamId"), in.Name)
	if err != nil {
		return err
	}
	return s.writeTeam(w, r, c, v)
}

// setTeamIcon is the admin choosing one of the clients' backgrounds for the
// team's icon, or the default (docs/adr/0086-a-team-has-an-icon.md).
func (s *Server) setTeamIcon(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.TeamIcon
	if err := decode(r, &in); err != nil {
		return err
	}
	v, err := s.Team.SetTeamIcon(r.Context(), c.user.ID, r.PathValue("teamId"), in.Icon)
	if err != nil {
		return err
	}
	return s.writeTeam(w, r, c, v)
}

// uploadTeamPicture is PUT /api/teams/{teamId}/icon/picture: the body is the
// picture itself, as an account's avatar is.
func (s *Server) uploadTeamPicture(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	b, err := readBody(r, team.AvatarMaxBytes)
	if err != nil {
		return err
	}
	v, err := s.Team.SetTeamPicture(r.Context(), c.user.ID, r.PathValue("teamId"), b)
	if err != nil {
		return err
	}
	return s.writeTeam(w, r, c, v)
}

// deleteTeam is an admin deleting their team, with everyone in it.
func (s *Server) deleteTeam(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.DeleteTeam
	if err := decode(r, &in); err != nil {
		return err
	}
	if err := s.Team.DeleteTeam(r.Context(), c.user.ID, r.PathValue("teamId"), in.Confirm); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) leaveTeam(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.LeaveTeam(r.Context(), c.user.ID, r.PathValue("teamId")); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) addMember(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.AddMember
	if err := decode(r, &in); err != nil {
		return err
	}
	added, err := s.Team.AddMember(r.Context(), c.user.ID, r.PathValue("teamId"), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, added)
	return nil
}

func (s *Server) removeMember(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.RemoveMember(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("userId")); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) resetMemberPassword(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	pw, err := s.Team.ResetMemberPassword(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("userId"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]string{"password": pw})
	return nil
}

func (s *Server) listInvites(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	invites, err := s.Team.ListInvites(r.Context(), c.user.ID, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, invites)
	return nil
}

func (s *Server) createInvite(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	created, err := s.Team.CreateInvite(r.Context(), c.user.ID, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, created)
	return nil
}

func (s *Server) revokeInvite(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.RevokeInvite(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id")); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) redeemInvite(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.RedeemInvite
	if err := decode(r, &in); err != nil {
		return err
	}
	joined, err := s.Team.RedeemInvite(r.Context(), c.user.ID, in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, joined)
	return nil
}

func (s *Server) listConfigs(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	configs, err := s.Team.ListConfigs(r.Context(), c.user.ID, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, configs)
	return nil
}

func (s *Server) updateConfig(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.UpdateConfig
	if err := decode(r, &in); err != nil {
		return err
	}
	// The CLI publishes skills alone (docs/adr/0099-the-cli-publishes-and-installs-skills.md); a configuration keeps its kind, and an admin's token edits only their own.
	if c.cli && in.Kind != "skill" {
		return wire.E(http.StatusForbidden, "cli_forbidden")
	}
	v, err := s.Team.UpdateConfig(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id"), in, c.cli)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, v)
	return nil
}

func (s *Server) deleteConfig(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.DeleteConfig(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id")); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) listProviders(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	providers, err := s.Team.ListProviders(r.Context(), c.user.ID, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, providers)
	return nil
}

func (s *Server) updateProvider(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.ProviderUpdate
	if err := decode(r, &in); err != nil {
		return err
	}
	v, err := s.Team.UpdateProvider(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id"), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, v)
	return nil
}

func (s *Server) deleteProvider(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.DeleteProvider(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id")); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) checkProvider(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.ProviderCheck
	if err := decode(r, &in); err != nil {
		return err
	}
	catalog, err := s.Team.CheckProvider(r.Context(), s.Gateway.Client, c.user.ID, r.PathValue("teamId"), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, catalog)
	return nil
}

func (s *Server) modelCatalog(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	provider := r.URL.Query().Get("provider")
	if provider == "" {
		var is wire.Issues
		is.Add("A provider name")
		return is.Err()
	}
	catalog, err := s.Team.ModelCatalog(r.Context(), s.Gateway.Client, c.user.ID, r.PathValue("teamId"), provider)
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, catalog)
	return nil
}

// Profile is GET and PATCH /api/profile.
type Profile struct {
	ID     string  `json:"id"`
	Email  *string `json:"email"`
	Name   *string `json:"name"`
	Handle string  `json:"handle"`
	Image  *string `json:"image"`
	Locale *string `json:"locale"`
}

func profileOf(u *ent.User) Profile {
	return Profile{ID: u.ID, Email: u.Email, Name: u.Name, Handle: handleOf(u), Image: u.Image, Locale: u.Locale}
}

// handleOf is the account's handle; every account has one once the server
// has started (db.AssignHandles).
func handleOf(u *ent.User) string {
	if u.Handle == nil {
		return ""
	}
	return *u.Handle
}

func (s *Server) getProfile(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, profileOf(c.user))
	return nil
}

func (s *Server) updateProfile(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.UpdateProfile
	if err := decode(r, &in); err != nil {
		return err
	}
	update := c.user.Update()
	if in.Name.Set {
		update.SetNillableName(in.Name.Value)
		if in.Name.Value == nil {
			update.ClearName()
		}
	}
	if in.Locale.Set {
		update.SetNillableLocale(in.Locale.Value)
		if in.Locale.Value == nil {
			update.ClearLocale()
		}
	}
	if in.Handle.Set && *in.Handle.Value != handleOf(c.user) {
		ok, err := s.Auth.ClaimHandleTry(r.Context(), c.user.ID)
		if err != nil {
			return err
		}
		if !ok {
			return wire.E(http.StatusTooManyRequests, wire.TooManyAttempts)
		}
		update.SetHandle(*in.Handle.Value)
	}
	u, err := update.Save(r.Context())
	if ent.IsConstraintError(err) {
		return wire.E(http.StatusConflict, wire.HandleTaken)
	}
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, profileOf(u))
	return nil
}

// uploadAvatar is PUT /api/profile/avatar: the body is the picture itself,
// a PNG, JPEG or WebP of at most team.AvatarMaxBytes (ADR 0085).
func (s *Server) uploadAvatar(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	b, err := readBody(r, team.AvatarMaxBytes)
	if err != nil {
		return err
	}
	u, err := s.Team.SetAvatar(r.Context(), c.user.ID, b)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, profileOf(u))
	return nil
}

// setFace is PUT /api/profile/face: one of the clients' drawn faces in place
// of a picture (ADR 0089).
func (s *Server) setFace(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.Face
	if err := decode(r, &in); err != nil {
		return err
	}
	u, err := s.Team.SetFace(r.Context(), c.user.ID, in.Face)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, profileOf(u))
	return nil
}

// removeAvatar is DELETE /api/profile/avatar: the face the account id picks
// shows again.
func (s *Server) removeAvatar(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	u, err := s.Team.ClearAvatar(r.Context(), c.user.ID)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, profileOf(u))
	return nil
}

// serveAvatar is GET /api/avatars/{id}, readable by anyone holding the
// address. An upload never changes under its id, so it is cached for good;
// it is served as the image its bytes say it is, never sniffed again by the
// browser, and sandboxed should it be opened on its own.
func (s *Server) serveAvatar(w http.ResponseWriter, r *http.Request) error {
	rc, err := s.Team.OpenAvatar(r.Context(), r.PathValue("id"))
	if err != nil {
		return err
	}
	defer rc.Close()
	b, err := io.ReadAll(io.LimitReader(rc, team.AvatarMaxBytes+1))
	if err != nil {
		return err
	}
	kind := team.AvatarType(b)
	if kind == "" || len(b) > team.AvatarMaxBytes {
		return wire.E(http.StatusNotFound, "not_found")
	}
	h := w.Header()
	h.Set("Content-Type", kind)
	h.Set("Cache-Control", "public, max-age=31536000, immutable")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "default-src 'none'; sandbox")
	_, err = w.Write(b)
	return err
}

func (s *Server) handOverAdmin(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.HandOverAdmin(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("userId")); err != nil {
		return err
	}
	return noContent(w)
}

// deleteAccount closes the caller's account, from the browser or from the
// phone app with its own token (ADR 0040), and ends this browser's session.
// Any other session or token opens nothing once the row is gone; a computer
// token never reaches this route.
func (s *Server) deleteAccount(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.DeleteAccount
	if err := decode(r, &in); err != nil {
		return err
	}
	if err := s.Team.DeleteAccount(r.Context(), c.user.ID, in.Confirm); err != nil {
		return err
	}
	s.endSession(w)
	return noContent(w)
}

// keyHolder is the person managing gateway keys in the console
// (docs/adr/0096-gateway-keys.md): a Bearer, an agent's or the app's, may not
// mint or revoke the credentials a harness spends with.
func (s *Server) keyHolder(r *http.Request) (*caller, error) {
	c, err := s.requireUser(r)
	if err != nil {
		return nil, err
	}
	if c.bearer {
		return nil, wire.E(http.StatusForbidden, wire.GatewayKeyBrowserOnly)
	}
	return c, nil
}

func (s *Server) listGatewayKeys(w http.ResponseWriter, r *http.Request) error {
	c, err := s.keyHolder(r)
	if err != nil {
		return err
	}
	keys, err := s.Team.ListGatewayKeys(r.Context(), c.user.ID, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, keys)
	return nil
}

func (s *Server) createGatewayKey(w http.ResponseWriter, r *http.Request) error {
	c, err := s.keyHolder(r)
	if err != nil {
		return err
	}
	var in wire.CreateGatewayKey
	if err := decode(r, &in); err != nil {
		return err
	}
	key, err := s.Team.CreateGatewayKey(r.Context(), c.user.ID, r.PathValue("teamId"), in)
	if err != nil {
		return err
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusCreated, key)
	return nil
}

func (s *Server) deleteGatewayKey(w http.ResponseWriter, r *http.Request) error {
	c, err := s.keyHolder(r)
	if err != nil {
		return err
	}
	if err := s.Team.DeleteGatewayKey(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("keyId")); err != nil {
		return err
	}
	return noContent(w)
}

// Join applications remain outside membership until their team's admin approves.
func (s *Server) listJoinRequests(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	rows, err := s.Team.ListJoinRequests(r.Context(), c.user.ID, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	noStore(w)
	writeJSON(w, http.StatusOK, rows)
	return nil
}
func (s *Server) cancelJoinRequest(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.CancelJoinRequest(r.Context(), c.user.ID, r.PathValue("id")); err != nil {
		return err
	}
	return noContent(w)
}

func (s *Server) decideJoinRequest(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	if err := s.Team.DecideJoinRequest(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("id"), r.PathValue("decision")); err != nil {
		return err
	}
	return noContent(w)
}
