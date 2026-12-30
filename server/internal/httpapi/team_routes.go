package httpapi

import (
	"context"
	"net/http"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/gateway"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

func (s *Server) memberActivity(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	out, err := s.Team.MemberActivity(r.Context(), c.user.ID, r.PathValue("teamId"), r.PathValue("userId"), r.URL.Query().Get("cursor"))
	if err != nil {
		return err
	}
	w.Header().Set("Cache-Control", "private, no-store")
	writeJSON(w, http.StatusOK, out)
	return nil
}

func (s *Server) createTeam(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requireUser(r)
	if err != nil {
		return err
	}
	var in wire.CreateTeam
	if err := decode(r, &in); err != nil {
		return err
	}
	created, err := s.Team.CreateTeam(r.Context(), c.user.ID, in)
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
	// The CLI publishes skills alone, and only as its member
	// (docs/adr/0099-the-cli-publishes-and-installs-skills.md):
	// an admin's token publishes into their own name, never the team's.
	if c.cli && in.Kind != "skill" {
		return wire.E(http.StatusForbidden, "cli_forbidden")
	}
	host, err := s.Team.HostOfGrant(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return err
	}
	view, err := s.Team.CreateConfig(r.Context(), c.user.ID, r.PathValue("teamId"), host, in, c.cli)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, view)
	return nil
}

type teamAccess struct {
	Edition      string          `json:"edition"`
	Access       string          `json:"access"`
	Capabilities map[string]bool `json:"capabilities"`
}

// Only called after membership and grant filtering. Keep resource permissions
// separate: an enabled feature does not make every resource writable.
func (s *Server) teamAccess(r *http.Request, c *caller, id string) (teamAccess, error) {
	a := teamAccess{Edition: "community", Access: auth.AccessWrite, Capabilities: map[string]bool{"knowledge": true, "artifacts": true, "loops": true}}
	if c.cli {
		a.Access = c.scope.Access
	}
	features := s.Capabilities
	if features.Premium {
		a.Edition = "premium"
	}
	for name, check := range map[string]func(context.Context, string, string) (bool, error){"cloudDsh": features.CloudDSH, "assistant": features.Assistant, "artifactState": features.ArtifactState, "webSearch": features.WebSearch} {
		a.Capabilities[name] = false
		if check != nil && !(name == "webSearch" && c.team != "") {
			enabled, err := check(r.Context(), c.user.ID, id)
			if err != nil {
				return teamAccess{}, err
			}
			a.Capabilities[name] = enabled
		}
	}
	return a, nil
}

func (s *Server) configs(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePlugin(r)
	if err != nil {
		return err
	}
	// A computer gets the team's models and what is installed on it; one the
	// relay does not know yet, a browser or a computer token, the models alone
	// (docs/adr/0098-installs-are-per-computer.md).
	host, err := s.Team.HostOfGrant(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return err
	}
	snap, err := s.Team.ConfigSnapshot(r.Context(), c.user.ID, host)
	if err != nil {
		return err
	}
	// A computer token reaches its one team, an agent's grant the teams it
	// lists (ADR 0108).
	if c.team != "" || c.scope.Listed {
		scoped := snap.Teams[:0]
		for _, t := range snap.Teams {
			if (c.team == "" || t.TeamID == c.team) && (!c.scope.Listed || c.scope.Reaches(t.TeamID)) {
				if t.ComputerMembership != c.computerMembership {
					t.CloudNotes = false
					t.ComputerMembership = ""
				}
				scoped = append(scoped, t)
			}
		}
		snap.Teams = scoped
	} else {
		for i := range snap.Teams {
			snap.Teams[i].CloudNotes = false
			snap.Teams[i].ComputerMembership = ""
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	type entry struct {
		team.TeamSnapshot
		teamAccess
	}
	entries := make([]entry, 0, len(snap.Teams))
	for _, t := range snap.Teams {
		a, err := s.teamAccess(r, c, t.TeamID)
		if err != nil {
			return err
		}
		entries = append(entries, entry{t, a})
	}
	writeJSON(w, http.StatusOK, map[string]any{"teams": entries})
	return nil
}

// gatewayKey reads a gateway key (docs/adr/0101-gateway-keys-belong-to-the-team.md)
// from the request: the team's caller, pinned to the path's team and metered
// under the key, never a member's. ok is false when the Bearer is no key.
func (s *Server) gatewayKey(r *http.Request) (who gateway.Caller, ok bool, err error) {
	token := bearerToken(r.Header.Get("Authorization"))
	if !auth.IsGatewayKey(token) {
		return gateway.Caller{}, false, nil
	}
	key, err := s.Team.OpenGatewayKey(r.Context(), r.PathValue("teamId"), token)
	if err != nil {
		return gateway.Caller{}, true, err
	}
	if key == nil {
		return gateway.Caller{}, true, errUnauthorized
	}
	return gateway.Caller{KeyID: key.ID, Team: key.TeamID}, true, nil
}

// models is OpenAI's model list for a team's gateway: what a harness may send
// as `model`, to a gateway key or to whoever may call the gateway.
func (s *Server) models(w http.ResponseWriter, r *http.Request) error {
	who, isKey, err := s.gatewayKey(r)
	if err != nil {
		return err
	}
	if !isKey {
		c, err := s.requirePlugin(r)
		if err != nil {
			return err
		}
		who = gateway.Caller{UserID: c.user.ID, Team: c.team}
	}
	models, err := s.Gateway.Models(r.Context(), who, r.PathValue("teamId"))
	if err != nil {
		return err
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]any{"object": "list", "data": models})
	return nil
}

func (s *Server) completions(w http.ResponseWriter, r *http.Request) error {
	// A gateway key opens this route and the model list alone.
	if who, isKey, err := s.gatewayKey(r); isKey {
		if err != nil {
			return err
		}
		body, err := readBody(r, gateway.MaxBody)
		if err != nil {
			return err
		}
		return s.Gateway.Completions(w, r, who, who.Team, body)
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
