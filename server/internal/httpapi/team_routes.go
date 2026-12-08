package httpapi

import (
	"net/http"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/gateway"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/web"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

func (s *Server) createTeam(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.CreateTeam
	if err := decode(r, &in); err != nil {
		return err
	}
	// The language the console is showing the creator, by the pages' own rule.
	profile := ""
	if c.user.Locale != nil {
		profile = *c.user.Locale
	}
	created, err := s.Team.CreateTeam(r.Context(), c.user.ID, in, web.ViewerLocale(r, profile))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, created)
	return nil
}

func (s *Server) createProvider(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.Provider
	if err := decode(r, &in); err != nil {
		return err
	}
	p, err := s.Team.CreateProvider(r.Context(), c.user.ID, r.PathValue("teamId"), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, p)
	return nil
}

func (s *Server) createConfig(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.ConfigInput
	if err := decode(r, &in); err != nil {
		return err
	}
	// The CLI publishes skills and MCP servers alone (docs/adr/0099-the-cli-publishes-and-installs-skills.md, docs/adr/0100-team-mcp-servers-are-templates.md).
	if c.cli && in.Kind != "skill" && in.Kind != "mcp" {
		return wire.E(http.StatusForbidden, "cli_forbidden")
	}
	host, err := s.Team.HostOfGrant(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return err
	}
	view, err := s.Team.CreateConfig(r.Context(), c.user.ID, r.PathValue("teamId"), host, in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, view)
	return nil
}

func (s *Server) configs(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	// A computer gets the team's models, the assistant and what is installed on
	// it; one the relay does not know yet, a browser or a computer token, the
	// models and the assistant alone (docs/adr/0098-installs-are-per-computer.md).
	host, err := s.Team.HostOfGrant(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return err
	}
	snap, err := s.Team.ConfigSnapshot(r.Context(), c.user.ID, host)
	if err != nil {
		return err
	}
	if c.team != "" {
		scoped := snap.Teams[:0]
		for _, t := range snap.Teams {
			if t.TeamID == c.team {
				scoped = append(scoped, t)
			}
		}
		snap.Teams = scoped
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, snap)
	return nil
}

func (s *Server) completions(w http.ResponseWriter, r *http.Request) error {
	// A gateway key (docs/adr/0096-gateway-keys.md) opens this route alone: the
	// call is its member's, pinned to its team and attributed to the key.
	if token := bearerToken(r.Header.Get("Authorization")); auth.IsGatewayKey(token) {
		key, err := s.Team.OpenGatewayKey(r.Context(), r.PathValue("teamId"), token)
		if err != nil {
			return err
		}
		if key == nil {
			return errUnauthorized
		}
		body, err := readBody(r, gateway.MaxBody)
		if err != nil {
			return err
		}
		who := gateway.Caller{UserID: key.UserID, Team: key.TeamID, ComputerID: "key:" + key.ID, ComputerName: key.Name}
		return s.Gateway.Completions(w, r, who, key.TeamID, body)
	}
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	body, err := readBody(r, gateway.MaxBody)
	if err != nil {
		return err
	}
	// Attribute only from the authenticated credential. Never accept another host's id from a request body/header.
	who := gateway.Caller{UserID: c.user.ID, Team: c.team}
	if c.team != "" {
		who.ComputerID, who.ComputerName = "computer:"+c.host, c.host
	} else if c.grant != "" && !c.app {
		host, err := s.Team.DB.RelayHost.Query().Where(relayhost.UserID(c.user.ID), relayhost.GrantID(c.grant)).Order(ent.Desc(relayhost.FieldLastSeenAt)).First(r.Context())
		if err != nil && !ent.IsNotFound(err) {
			return err
		}
		if host != nil {
			who.ComputerID, who.ComputerName = "relay:"+host.ID, host.Name
		} else {
			// A sign-in not yet registered with the relay is still distinct, but never guessed to be a known host.
			who.ComputerID = "login:" + c.grant
			grant, err := s.Auth.DB.PluginGrant.Get(r.Context(), c.grant)
			if err != nil {
				return err
			}
			if grant.Device != nil {
				who.ComputerName = *grant.Device
			}
		}
	}
	return s.Gateway.Completions(w, r, who, r.PathValue("teamId"), body)
}
