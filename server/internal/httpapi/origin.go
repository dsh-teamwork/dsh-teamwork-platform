package httpapi

import (
	"net/http"
	"strings"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// The headers the plugin and a computer say who acted with (ADR 0090): the
// actor, person or agent; an agent's session; and, for a plugin whose DSH has
// not reached the relay, its computer's name.
const (
	actorHeader    = "Teamwork-Actor"
	sessionHeader  = "Teamwork-Session"
	computerHeader = "Teamwork-Computer"
)

// maxSession is the longest session id a change records.
const maxSession = 128

// origin is where a request came from (ADR 0090). The client is told by the
// credential; the console's cookie and the app's token are a person. The
// plugin and a computer say their actor in Teamwork-Actor, an agent unless it
// says person, and an agent its session. The computer is the plugin grant's,
// as the relay last saw it, or the computer token's; a read, which records
// nothing, does not look it up.
func (s *Server) origin(r *http.Request, c *caller) (origin.Origin, error) {
	switch {
	case !c.bearer:
		return origin.FromConsole(), nil
	case c.app:
		return origin.Origin{Actor: origin.Person, Client: origin.App}, nil
	}
	o := origin.Origin{Actor: origin.Agent, Client: origin.Plugin}
	// The CLI is another harness's agent (ADR 0097), whatever it says: a
	// person's steps are never its to take.
	if c.cli {
		if session := strings.TrimSpace(r.Header.Get(sessionHeader)); len(session) <= maxSession {
			o.Session = session
		}
	} else if strings.EqualFold(strings.TrimSpace(r.Header.Get(actorHeader)), origin.Person) {
		o.Actor = origin.Person
	} else if session := strings.TrimSpace(r.Header.Get(sessionHeader)); len(session) <= maxSession {
		o.Session = session
	}
	if c.team != "" {
		o.Client, o.Computer = origin.Computer, c.host
		return o, nil
	}
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		return o, nil
	}
	computer, err := s.Auth.GrantComputer(r.Context(), c.user.ID, c.grant)
	if err != nil {
		return origin.Origin{}, err
	}
	if computer == "" {
		if name, ok := wire.DeviceName(r.Header.Get(computerHeader)); ok {
			computer = name
		}
	}
	o.Computer = computer
	return o, nil
}
