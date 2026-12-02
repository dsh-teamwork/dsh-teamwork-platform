package httpapi_test

import (
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// A handle is the account's own to change, unique across the instance, and
// free for anybody the moment its holder gives it up (ADR 0083).
func TestChangingAHandle(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		ann, annID := e.person("ann@x.io")
		bo, _ := e.person("bo@y.io")
		if h := must(t, ann.get("/api/profile"), 200)["handle"]; h != "ann" {
			t.Fatalf("derived handle: %v", h)
		}

		if h := must(t, ann.send("PATCH", "/api/profile", map[string]any{"handle": " @Annie "}), 200)["handle"]; h != "annie" {
			t.Fatalf("changed handle: %v", h)
		}
		refused(t, "a handle another account holds", bo.send("PATCH", "/api/profile", map[string]any{"handle": "annie"}), 409, "handle_taken")
		refused(t, "a reserved handle", bo.send("PATCH", "/api/profile", map[string]any{"handle": "everyone"}), 400, "handle_invalid")
		refused(t, "a malformed handle", bo.send("PATCH", "/api/profile", map[string]any{"handle": "bo bo"}), 400, "handle_invalid")
		refused(t, "clearing the handle", bo.send("PATCH", "/api/profile", map[string]any{"handle": nil}), 400, "handle_invalid")
		// The handle Ann gave up is anybody's at once.
		must(t, bo.send("PATCH", "/api/profile", map[string]any{"handle": "ann"}), 200)

		teamID := newTeam(t, ann, "Mentions")
		members := must(t, ann.get("/api/teams/"+teamID), 200)["members"].([]any)
		if m := members[0].(map[string]any); m["userId"] != annID || m["handle"] != "annie" {
			t.Fatalf("member row: %v", m)
		}
		if h := must(t, ann.get("/api/auth/session"), 200)["user"].(map[string]any)["handle"]; h != "annie" {
			t.Fatalf("session handle: %v", h)
		}

		// Tries are counted, so nobody can list the instance's handles by
		// trying them; keeping the same handle costs none.
		for i := 0; i < 19; i++ {
			refused(t, "a taken handle", ann.send("PATCH", "/api/profile", map[string]any{"handle": "ann"}), 409, "handle_taken")
		}
		must(t, ann.send("PATCH", "/api/profile", map[string]any{"handle": "annie"}), 200)
		refused(t, "the 21st try in an hour", ann.send("PATCH", "/api/profile", map[string]any{"handle": "ann-2"}), 429, "too_many_attempts")
	})
}
