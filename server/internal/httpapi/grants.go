package httpapi

import (
	"net/http"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// The account's devices: every sign-in of the DSH plugin, the phone app, the Teamwork CLI or an MCP client
// that still opens (ADR 0060), listed and revoked by its person. A plugin's
// token is an agent's (ADR 0084), and an agent neither sees nor ends its
// person's sign-ins.

// GrantView is one sign-in in GET /api/grants.
type GrantView struct {
	ID        string  `json:"id"`
	Client    string  `json:"client"`
	Via       string  `json:"via"`
	Device    *string `json:"device"`
	Computer  *string `json:"computer"`
	CreatedAt string  `json:"createdAt"`
	UsedAt    string  `json:"usedAt"`
	LapsesAt  string  `json:"lapsesAt"`
	// Current is the phone app's own sign-in, when the app is asking.
	Current bool `json:"current"`
	// Access and Teams are what it reaches (ADR 0108): teams is null for
	// every team its person is in.
	Access string          `json:"access"`
	Teams  []GrantTeamView `json:"teams"`
}

// GrantTeamView is a team a sign-in lists.
type GrantTeamView struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

func (s *Server) requirePerson(r *http.Request) (*caller, error) {
	c, err := s.requireUser(r)
	if err != nil {
		return nil, err
	}
	if c.bearer && !c.app {
		return nil, wire.E(http.StatusForbidden, "agent_not_allowed")
	}
	return c, nil
}

func (s *Server) listGrants(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePerson(r)
	if err != nil {
		return err
	}
	grants, err := s.Auth.Grants(r.Context(), c.user.ID)
	if err != nil {
		return err
	}
	out := make([]GrantView, len(grants))
	for i, g := range grants {
		client := "plugin"
		if g.Client == auth.ClientApp || auth.Agent(g.Client) {
			client = g.Client
		}
		out[i] = GrantView{ID: g.ID, Client: client, Via: g.Via, CreatedAt: team.Time(g.CreatedAt), UsedAt: team.Time(g.UsedAt),
			LapsesAt: team.Time(g.LapsesAt), Current: c.bearer && c.grant == g.ID, Device: optional(g.Device), Computer: optional(g.Computer),
			Access: g.Access}
		if g.Listed {
			out[i].Teams = make([]GrantTeamView, len(g.Teams))
			for j, t := range g.Teams {
				out[i].Teams[j] = GrantTeamView{ID: t.ID, Name: t.Name}
			}
		}
	}
	noStore(w)
	writeJSON(w, http.StatusOK, out)
	return nil
}

func (s *Server) revokeGrant(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePerson(r)
	if err != nil {
		return err
	}
	found, err := s.Auth.RevokeGrant(r.Context(), c.user.ID, r.PathValue("id"))
	if err != nil {
		return err
	}
	if !found {
		return wire.E(http.StatusNotFound, "grant_not_found")
	}
	return noContent(w)
}

func (s *Server) revokeGrants(w http.ResponseWriter, r *http.Request) error {
	c, err := s.requirePerson(r)
	if err != nil {
		return err
	}
	if err := s.Auth.RevokeGrants(r.Context(), c.user.ID); err != nil {
		return err
	}
	return noContent(w)
}

// optional is a text that may be empty as JSON: null for none.
func optional(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
