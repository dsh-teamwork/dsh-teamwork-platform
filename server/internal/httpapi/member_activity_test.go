package httpapi_test

import (
	"encoding/json"
	"fmt"
	"net/url"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func memberFeed(t *testing.T, r response) ([]map[string]any, string) {
	t.Helper()
	page := must(t, r, 200)
	if _, ok := page["nextCursor"]; !ok || len(page) != 2 {
		t.Fatalf("unexpected feed envelope: %v", page)
	}
	cursor, _ := page["nextCursor"].(string)
	if page["nextCursor"] != nil && cursor == "" {
		t.Fatalf("invalid next cursor: %v", page["nextCursor"])
	}
	var items []map[string]any
	for _, v := range page["items"].([]any) {
		row := v.(map[string]any)
		if len(row) != 6 {
			t.Fatalf("unexpected activity fields: %v", row)
		}
		for _, key := range []string{"id", "kind", "action", "targetId", "title"} {
			if s, ok := row[key].(string); !ok || s == "" {
				t.Fatalf("missing %s: %v", key, row)
			}
		}
		if row["at"] == nil {
			t.Fatalf("missing timestamp: %v", row)
		}
		items = append(items, row)
	}
	return items, cursor
}

func TestMemberActivityRequiresBothMembersCurrentAccess(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		team, admin, author, viewer, other, aid, vid, oid := loopTeam(t, e)
		base := "/api/teams/" + team
		feed := base + "/members/" + aid + "/activity"
		loop := func(who *browser, path, title, to string) string {
			return must(t, who.post(path, map[string]any{"kind": "ask", "title": title, "body": "private-body-marker", "to": []string{to}}), 201)["id"].(string)
		}
		visible := loop(author, base+"/loops", "Visible loop", vid)
		must(t, viewer.post(base+"/loops/"+visible+"/reply", map[string]any{"body": "private-reply-marker"}), 200)
		asked := loop(viewer, base+"/loops", "Only the reply belongs to author", aid)
		must(t, author.post(base+"/loops/"+asked+"/reply", map[string]any{"body": "private-reply-marker"}), 200)
		loop(author, base+"/loops", "Secret loop title", oid)
		loop(author, base+"/loop-drafts", "Secret draft title", vid)
		second := newTeam(t, admin, "Elsewhere")
		for _, b := range []*browser{author, viewer} {
			_, token := invite(t, admin, second)
			admitByInvite(t, admin, b, token)
		}
		loop(author, "/api/teams/"+second+"/loops", "Not in this team", vid)
		kb := base + "/knowledge"
		space := must(t, admin.post(kb+"/spaces", map[string]string{"name": "Space"}), 201)["id"].(string)
		access := func(readers, editors []string) {
			must(t, admin.send("PUT", kb+"/spaces/"+space+"/access", map[string]any{"reading": "members", "readers": readers, "editors": editors}), 200)
		}
		access([]string{vid}, []string{aid})
		doc := must(t, author.post(kb+"/documents", map[string]string{"spaceId": space, "title": "Visible document", "text": "private-document-marker"}), 201)["id"].(string)
		artifact := must(t, publish(t, e.pluginFor(author), base+"/artifacts", map[string]any{"title": "Former secret title", "kind": "html"}, map[string]string{"index.html": "private-artifact-marker"}), 201)["id"].(string)
		ap := base + "/artifacts/" + artifact
		must(t, author.send("PATCH", ap, map[string]string{"title": "Visible artifact"}), 204)
		share := func(mode string, members []string) {
			must(t, author.send("PUT", ap+"/sharing", map[string]any{"mode": mode, "members": members}), 204)
		}
		share("members", []string{vid, oid})
		check := func(wantDoc, wantArtifact bool) {
			t.Helper()
			rows, c := memberFeed(t, viewer.get(feed))
			if c != "" {
				t.Fatal("cursor for a short feed")
			}
			want := map[string]string{"loop:opened:" + visible: "Visible loop", "loop:replied:" + asked: "Only the reply belongs to author"}
			if wantDoc {
				want["document:created:"+doc] = "Visible document"
			}
			if wantArtifact {
				for _, action := range []string{"renamed", "sharing"} {
					want["artifact:"+action+":"+artifact] = "Visible artifact"
				}
			}
			got := map[string]string{}
			for _, row := range rows {
				got[fmt.Sprintf("%s:%s:%s", row["kind"], row["action"], row["targetId"])] = row["title"].(string)
			}
			if len(rows) != len(want) || !reflect.DeepEqual(want, got) {
				t.Fatalf("want %v, got %v", want, rows)
			}
			b, _ := json.Marshal(rows)
			for _, private := range []string{"private-", "Former secret title", aid, vid, oid, "@x.io"} {
				if strings.Contains(string(b), private) {
					t.Fatalf("private value %q in activity: %s", private, b)
				}
			}
		}
		check(true, true)
		access([]string{vid}, nil)
		must(t, viewer.get(kb+"/documents/"+doc), 200)
		must(t, author.get(kb+"/documents/"+doc), 404)
		check(false, true)
		access(nil, []string{aid})
		must(t, author.get(kb+"/documents/"+doc), 200)
		must(t, viewer.get(kb+"/documents/"+doc), 404)
		share("private", nil)
		check(false, false)
		self, _ := memberFeed(t, author.get(feed))
		for _, r := range self {
			if r["title"] == "Secret draft title" || r["title"] == "Not in this team" {
				t.Fatalf("unexpected private or cross-team event %v", r)
			}
		}
		must(t, other.get("/api/teams/"+second+"/members/"+aid+"/activity"), 404)
		must(t, viewer.get("/api/teams/"+second+"/members/"+oid+"/activity"), 404)
		must(t, author.send("DELETE", base+"/membership", nil), 204)
		must(t, viewer.get(feed), 404)
	})
}

func TestMemberActivityPagesAcrossSourcesAtTheSameInstant(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		team, admin, author, viewer, _, aid, vid, _ := loopTeam(t, e)
		base := "/api/teams/" + team
		kb := base + "/knowledge"
		space := must(t, admin.post(kb+"/spaces", map[string]string{"name": "Docs"}), 201)["id"].(string)
		must(t, admin.send("PUT", kb+"/spaces/"+space+"/access", map[string]any{"reading": "team", "readers": []string{}, "editors": []string{aid}}), 200)
		expected := map[string]int{}
		for i := 0; i < 11; i++ {
			title := fmt.Sprintf("Item %d", i)
			id := must(t, author.post(base+"/loops", map[string]any{"title": title, "body": "private", "kind": "ask", "to": []string{vid}}), 201)["id"].(string)
			expected["loop:"+id] = 1
			if i == 0 {
				path := base + "/loops/" + id
				must(t, author.post(path+"/archive", nil), 204)
				must(t, viewer.get(path), 200)
			}
			id = must(t, author.post(kb+"/documents", map[string]string{"spaceId": space, "title": title, "text": "private"}), 201)["id"].(string)
			expected["document:"+id] = 1
			if i == 0 {
				path := kb + "/documents/" + id
				must(t, admin.post(path+"/archive", nil), 204)
				must(t, viewer.get(path), 200)
			}
		}
		art := must(t, publish(t, e.pluginFor(author), base+"/artifacts", map[string]any{"title": "Item", "kind": "html"}, map[string]string{"index.html": "private"}), 201)["id"].(string)
		must(t, author.send("PUT", base+"/artifacts/"+art+"/sharing", map[string]string{"mode": "team"}), 204)
		must(t, author.post(base+"/artifacts/"+art+"/archive", nil), 204)
		must(t, viewer.get(base+"/artifacts/"+art), 200)
		expected["artifact:"+art] = 2
		// Match the precision all three databases can store; the independent source rows now need both tie-breakers.
		at := time.Now().UTC().Truncate(time.Second)
		param := "?"
		if d.Name == "postgres" {
			param = "$1"
		}
		for _, table := range []string{"loop_events", "knowledge_versions", "team_activities"} {
			if _, err := d.SQL.Exec("UPDATE "+table+" SET created_at = "+param, at); err != nil {
				t.Fatal(err)
			}
		}
		feed := base + "/members/" + aid + "/activity"
		first, cursor := memberFeed(t, e.appFor(viewer).get(feed))
		if len(first) != 20 || cursor == "" {
			t.Fatalf("first page: %d, %q", len(first), cursor)
		}
		second, next := memberFeed(t, viewer.get(feed+"?cursor="+url.QueryEscape(cursor)))
		if len(second) != 4 || next != "" {
			t.Fatalf("last page: %d, %q", len(second), next)
		}
		rows := append(first, second...)
		got := map[string]int{}
		seen := map[string]bool{}
		for _, r := range rows {
			k := r["id"].(string)
			if seen[k] || r["at"] != rows[0]["at"] {
				t.Fatalf("duplicate or untied row: %v", r)
			}
			seen[k] = true
			got[fmt.Sprintf("%s:%s", r["kind"], r["targetId"])]++
		}
		if !reflect.DeepEqual(got, expected) {
			t.Fatalf("paged rows: %v; want %v", got, expected)
		}
		again, c := memberFeed(t, viewer.get(feed))
		if !reflect.DeepEqual(again, first) || c != cursor {
			t.Fatal("unchanged first page is unstable")
		}
	})
}
