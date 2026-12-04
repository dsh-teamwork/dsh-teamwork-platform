// Package origin is where a change came from (ADR 0090): whether a person or
// their agent made it, through which client, on which computer and in which
// session. Every write in knowledge and artifacts records one; it never
// decides what a caller may do.
package origin

import (
	"strings"
	"unicode"
	"unicode/utf8"
)

// The actors: a person, or the agent acting for them.
const (
	Person = "person"
	Agent  = "agent"
)

// The clients, told by the credential that called: the console's cookie, the
// phone app's token (ADR 0084), the DSH plugin's token, or a computer token
// (ADR 0038).
const (
	Console  = "console"
	App      = "app"
	Plugin   = "plugin"
	Computer = "computer"
)

// Origin is one change's provenance. Computer is the DSH or cloud computer it
// came from, empty from the console and the app; Session is an agent's
// session, empty for a person.
type Origin struct {
	Actor    string `json:"actor"`
	Client   string `json:"client"`
	Computer string `json:"computer"`
	Session  string `json:"sessionId"`
}

// IsAgent says whether an agent made the change.
func (o Origin) IsAgent() bool { return o.Actor == Agent }

// FromConsole is a person in the browser.
func FromConsole() Origin { return Origin{Actor: Person, Client: Console} }

// WithBody fills what a plugin from before ADR 0090 put in a body, not in
// headers: an agent's session and its computer, each only where the headers
// and the grant left it empty, and only a value of a size the headers allow.
// It is dropped once no supported plugin sends them.
func (o Origin) WithBody(computer, session string) Origin {
	if o.Client != Plugin {
		return o
	}
	if o.Actor == Agent && o.Session == "" && len(session) <= 128 {
		o.Session = strings.TrimSpace(session)
	}
	if name := strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}
		return r
	}, computer)); o.Computer == "" && utf8.RuneCountInString(name) <= 64 {
		o.Computer = name
	}
	return o
}
