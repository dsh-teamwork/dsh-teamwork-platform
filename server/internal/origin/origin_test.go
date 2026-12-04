package origin

import "testing"

func TestWithBodyFillsOnlyWhatAnOlderPluginLeftOut(t *testing.T) {
	agent := Origin{Actor: Agent, Client: Plugin}
	if got := agent.WithBody(" laptop\x07 ", "s1"); got.Computer != "laptop" || got.Session != "s1" {
		t.Fatalf("older plugin's body not read: %+v", got)
	}
	said := Origin{Actor: Agent, Client: Plugin, Computer: "relay", Session: "header"}
	if got := said.WithBody("body", "body"); got != said {
		t.Fatalf("headers and grant must win: %+v", got)
	}
	person := Origin{Actor: Person, Client: Plugin}
	if got := person.WithBody("", "s1"); got.Session != "" {
		t.Fatalf("a person has no session: %+v", got)
	}
	long := make([]byte, 129)
	for i := range long {
		long[i] = 'a'
	}
	if got := agent.WithBody(string(long[:65]), string(long)); got.Session != "" || got.Computer != "" {
		t.Fatalf("oversized values must be dropped: %+v", got)
	}
	computer := Origin{Actor: Agent, Client: Computer, Computer: "cloud"}
	if got := computer.WithBody("other", "s1"); got != computer {
		t.Fatalf("only the plugin sent these in a body: %+v", got)
	}
}
