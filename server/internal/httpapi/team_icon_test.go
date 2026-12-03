package httpapi_test

import (
	"net/http"
	"strings"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// A team's icon (ADR 0086): only its admin changes it; a background is a
// `tw:` id; a picture is kept as an avatar is, and the one it replaces, or the
// team's deletion, takes its bytes away.
func TestTeamIcon(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		ann, _ := e.person("ann@x.io")
		teamID := newTeam(t, ann, "Faces")
		bob, _ := joined(t, e, ann, teamID, "bob@x.io")
		served := func(path string) int {
			t.Helper()
			res, err := http.Get(e.url + path)
			if err != nil {
				t.Fatal(err)
			}
			res.Body.Close()
			return res.StatusCode
		}
		icon := func(b *browser, v any) response {
			return b.send("PUT", "/api/teams/"+teamID+"/icon", map[string]any{"icon": v})
		}
		upload := func(b *browser, body string) response {
			return do(t, b.client, "PUT", e.url+"/api/teams/"+teamID+"/icon/picture", body, map[string]string{"Origin": b.origin, "Content-Type": "image/png"})
		}
		listed := func(b *browser) any {
			t.Helper()
			for _, item := range jsonArray(t, b.get("/api/teams")) {
				if m := item.(map[string]any); m["id"] == teamID {
					return m["icon"]
				}
			}
			t.Fatal("team not listed")
			return nil
		}

		if v := must(t, ann.get("/api/teams/"+teamID), 200); v["icon"] != nil {
			t.Fatalf("a new team's icon: %v", v["icon"])
		}
		if got := must(t, icon(ann, "tw:dawn"), 200)["icon"]; got != "tw:dawn" {
			t.Fatalf("chosen: %v", got)
		}
		if got := listed(bob); got != "tw:dawn" {
			t.Fatalf("a member's list: %v", got)
		}

		refused(t, "a member choosing", icon(bob, "tw:tide"), 403, "admin_required")
		refused(t, "a member uploading", upload(bob, squarePNG(t, 32)), 403, "admin_required")
		refused(t, "an address for a background", icon(ann, "https://example.com/x.png"), 400, "icon_invalid")
		refused(t, "an avatar's address for a background", icon(ann, "/api/avatars/abc"), 400, "icon_invalid")
		refused(t, "no picture", upload(ann, "<svg/>"), 400, "avatar_invalid")

		first := must(t, upload(ann, squarePNG(t, 64)), 200)["icon"].(string)
		if !strings.HasPrefix(first, "/api/avatars/") || served(first) != 200 {
			t.Fatalf("uploaded: %q", first)
		}
		second := must(t, upload(ann, squarePNG(t, 32)), 200)["icon"].(string)
		if served(first) != 404 || served(second) != 200 {
			t.Fatal("the replaced picture is still served")
		}
		if got := must(t, icon(ann, nil), 200)["icon"]; got != nil {
			t.Fatalf("back to the default: %v", got)
		}
		if served(second) != 404 {
			t.Fatal("a picture the default replaced is still served")
		}

		third := must(t, upload(ann, squarePNG(t, 48)), 200)["icon"].(string)
		must(t, ann.send("DELETE", "/api/teams/"+teamID, map[string]string{"confirm": "Faces"}), 204)
		if served(third) != 404 {
			t.Fatal("a deleted team's picture is still served")
		}
	})
}

// Renaming a team: its admin alone, trimmed and validated as a new team's
// name, and every member sees it at once.
func TestTeamName(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		ann, _ := e.person("ann@x.io")
		teamID := newTeam(t, ann, "Before")
		bob, _ := joined(t, e, ann, teamID, "bob@x.io")
		rename := func(b *browser, name string) response {
			return b.send("PUT", "/api/teams/"+teamID+"/name", map[string]any{"name": name})
		}

		refused(t, "a member renaming", rename(bob, "Mine"), 403, "admin_required")
		refused(t, "an empty name", rename(ann, "   "), 400, "invalid_request")
		refused(t, "a name too long", rename(ann, strings.Repeat("a", 101)), 400, "invalid_request")

		if got := must(t, rename(ann, "  After  "), 200)["name"]; got != "After" {
			t.Fatalf("renamed: %v", got)
		}
		if got := must(t, bob.get("/api/teams/"+teamID), 200)["name"]; got != "After" {
			t.Fatalf("a member sees: %v", got)
		}
	})
}
