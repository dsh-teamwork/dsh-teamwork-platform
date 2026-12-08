package httpapi_test

import (
	"encoding/json"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/assetinstall"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// Only the team's models and the assistant reach a DSH unasked; everything
// else is installed on one computer at a time, by that computer's plugin
// (docs/adr/0098-installs-are-per-computer.md).
func TestInstallsArePerComputer(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		env := start(t, d, options{})
		admin := env.admin("installs-admin@x.io")
		owner, _ := env.person("installs-owner@x.io")
		member, memberID := env.person("installs-member@x.io")
		outsider, _ := env.person("installs-outsider@x.io")
		teamID := newTeam(t, admin, "Team installs")
		for _, b := range []*browser{owner, member} {
			_, token := invite(t, admin, teamID)
			must(t, b.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		}
		base := "/api/teams/" + teamID

		ownerLaptop, ownerHost := env.computerFor(owner, "owner-laptop")
		laptop, laptopHost := env.computerFor(member, "laptop")
		desktop, _ := env.computerFor(member, "desktop")
		unknown := env.pluginFor(member)
		synced := func(p *plugin) map[string]map[string]any {
			t.Helper()
			out := map[string]map[string]any{}
			for _, row := range must(t, p.get("/api/configs"), 200)["teams"].([]any)[0].(map[string]any)["configs"].([]any) {
				config := row.(map[string]any)
				out[config["id"].(string)] = config
			}
			return out
		}
		assistant := ""
		for id, config := range synced(unknown) {
			if config["builtin"] == "team-assistant" {
				assistant = id
			}
		}
		if got := synced(unknown); assistant == "" || len(got) != 1 {
			t.Fatalf("a new computer receives the assistant alone: %v", got)
		}

		// Publishing installs nothing, except on the computer that published.
		teamPreset := must(t, admin.post(base+"/configs", map[string]any{"kind": "preset", "name": "Team review", "data": map[string]any{}}), 201)["id"].(string)
		fromBrowser := must(t, owner.post(base+"/configs", map[string]any{"kind": "preset", "name": "Browser notes", "data": map[string]any{}}), 201)["id"].(string)
		id := must(t, ownerLaptop.post(base+"/configs", map[string]any{"kind": "preset", "name": "Daily notes", "memberAsset": true, "data": map[string]any{}}), 201)["id"].(string)
		if got := synced(ownerLaptop); got[id] == nil || got[fromBrowser] != nil || got[teamPreset] != nil {
			t.Fatalf("only what the laptop published is on it: %v", got)
		}
		if got := synced(laptop); len(got) != 1 {
			t.Fatalf("a team's or a member's item reached a computer unasked: %v", got)
		}

		// A recommendation is a label: it installs nothing and leaves the item's time.
		before := jsonArray(t, member.get(base+"/configs"))
		refused(t, "a member recommending", member.send("PUT", base+"/recommendations/"+id, map[string]int{"version": 1}), 403, "admin_required")
		refused(t, "recommending the assistant", admin.send("PUT", base+"/recommendations/"+assistant, map[string]int{"version": 1}), 400, "invalid_request")
		refused(t, "recommending a version that does not exist", admin.send("PUT", base+"/recommendations/"+id, map[string]int{"version": 7}), 404, "revision_not_found")
		must(t, admin.send("PUT", base+"/recommendations/"+id, map[string]int{"version": 1}), 204)
		must(t, admin.send("PUT", base+"/recommendations/"+teamPreset, map[string]int{"version": 1}), 204)
		if got := synced(laptop); len(got) != 1 {
			t.Fatalf("a recommendation installed something: %v", got)
		}
		for i, row := range jsonArray(t, member.get(base+"/configs")) {
			config := row.(map[string]any)
			if config["id"] == id && (config["recommendedVersion"] != float64(1) || config["updatedAt"] != before[i].(map[string]any)["updatedAt"]) {
				t.Fatalf("the recommendation is not a label on the item: %v", config)
			}
		}

		// Installing reaches that computer alone.
		install := base + "/installs/" + id
		refused(t, "a computer the relay does not know", unknown.send("PUT", install, map[string]string{"mode": "latest"}), 409, "host_unknown")
		refused(t, "a browser", member.send("PUT", install, map[string]string{"mode": "latest"}), 409, "host_unknown")
		refused(t, "an outsider", outsider.send("PUT", install, map[string]string{"mode": "latest"}), 409, "host_unknown")
		refused(t, "latest at a version", laptop.send("PUT", install, map[string]any{"mode": "latest", "version": 1}), 400, "invalid_request")
		refused(t, "an unknown mode", laptop.send("PUT", install, map[string]string{"mode": "removed"}), 400, "invalid_request")
		refused(t, "installing the assistant", laptop.send("PUT", base+"/installs/"+assistant, map[string]string{"mode": "latest"}), 400, "invalid_request")
		must(t, laptop.send("PUT", install, map[string]string{"mode": "latest"}), 204)
		must(t, laptop.send("PUT", base+"/installs/"+teamPreset, map[string]string{"mode": "latest"}), 204)
		if got := synced(laptop); got[id] == nil || got[teamPreset] == nil {
			t.Fatalf("the laptop lacks what it installed: %v", got)
		}
		if got := synced(desktop); got[id] != nil || got[teamPreset] != nil {
			t.Fatalf("installing on the laptop reached the desktop: %v", got)
		}

		// Following the latest moves with the author; a pin stays.
		must(t, owner.send("PATCH", base+"/configs/"+id, map[string]any{"kind": "preset", "name": "Daily notes revised", "version": 1, "data": map[string]any{}}), 200)
		must(t, desktop.send("PUT", install, map[string]any{"mode": "pinned", "version": 1}), 204)
		if got := synced(laptop)[id]; got["version"] != float64(2) || got["name"] != "Daily notes revised" {
			t.Fatalf("the laptop does not follow the latest: %v", got)
		}
		if got := synced(desktop)[id]; got["version"] != float64(1) || got["name"] != "Daily notes" {
			t.Fatalf("the desktop's pin moved: %v", got)
		}
		d.Client.ConfigRevision.Create().SetTeamID(teamID).SetConfigID(id).SetVersion(99).SetKind("preset").
			SetName("Historical direct route").SetData(json.RawMessage(`{"provider":"stub","model":"member-model"}`)).SetSource("direct").ExecX(t.Context())
		refused(t, "pinning a historical direct route", desktop.send("PUT", install, map[string]any{"mode": "pinned", "version": 99}), 400, "invalid_request")
		pinned := d.Client.AssetInstall.Query().Where(assetinstall.ConfigID(id), assetinstall.HostIDNEQ(laptopHost), assetinstall.UserID(memberID)).OnlyX(t.Context())
		d.Client.AssetInstall.UpdateOneID(pinned.ID).SetVersion(99).ExecX(t.Context())
		refused(t, "the gateway on an already pinned direct route", chat(desktop, id, map[string]any{"messages": []any{map[string]string{"role": "user", "content": "hello"}}}), 403, "model_forbidden")
		must(t, desktop.send("PUT", install, map[string]any{"mode": "pinned", "version": 1}), 204)

		// The catalogue counts members, not computers, and lists the caller's own installs.
		catalogue := must(t, member.get(base+"/catalogue"), 200)
		if users := catalogue["users"].(map[string]any); users[id] != float64(2) || users[teamPreset] != float64(1) {
			t.Fatalf("users: %v", users)
		}
		if installs := catalogue["installs"].([]any); len(installs) != 3 {
			t.Fatalf("installs: %v", installs)
		}
		if installs := must(t, owner.get(base+"/catalogue"), 200)["installs"].([]any); len(installs) != 1 || installs[0].(map[string]any)["hostId"] != ownerHost {
			t.Fatalf("the owner's installs: %v", installs)
		}
		if here := must(t, ownerLaptop.get(base+"/catalogue"), 200)["host"]; here != ownerHost {
			t.Fatalf("the plugin is not told which computer it is: %v", here)
		}
		refused(t, "an outsider's catalogue", outsider.get(base+"/catalogue"), 404, "team_not_found")

		// A withdrawn item stays where it is and goes nowhere new.
		must(t, admin.send("DELETE", base+"/configs/"+id, nil), 204)
		if synced(laptop)[id] == nil {
			t.Fatal("a withdrawn item left a computer it was installed on")
		}
		refused(t, "recommending a withdrawn item", admin.send("PUT", base+"/recommendations/"+id, map[string]int{"version": 2}), 409, "config_conflict")
		refused(t, "repinning a withdrawn item", laptop.send("PUT", install, map[string]any{"mode": "pinned", "version": 1}), 409, "config_conflict")
		must(t, laptop.send("PUT", install, map[string]string{"mode": "latest"}), 204)
		if archived := must(t, member.get(base+"/catalogue"), 200)["archived"].([]any); len(archived) != 1 || archived[0].(map[string]any)["id"] != id {
			t.Fatalf("a member who has a withdrawn item sees it: %v", archived)
		}

		// Uninstalling leaves the other computer.
		must(t, laptop.send("DELETE", install, nil), 204)
		if synced(laptop)[id] != nil || synced(desktop)[id] == nil {
			t.Fatal("uninstalling from the laptop reached the desktop")
		}
		refused(t, "uninstalling from a browser", member.send("DELETE", install, nil), 409, "host_unknown")

		// Deleting a team item and removing a member take their installs with them.
		must(t, admin.send("DELETE", base+"/configs/"+teamPreset, nil), 204)
		if d.Client.AssetInstall.Query().Where(assetinstall.ConfigID(teamPreset)).ExistX(t.Context()) {
			t.Fatal("a deleted item's installs survived")
		}
		must(t, admin.send("DELETE", base+"/members/"+memberID, nil), 204)
		if d.Client.AssetInstall.Query().Where(assetinstall.UserID(memberID)).ExistX(t.Context()) {
			t.Fatal("a removed member's installs survived")
		}
	})
}

// A withdrawal by its owner can be republished; an administrator's cannot.
func TestWithdrawnAssetsRepublish(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		env := start(t, d, options{})
		admin := env.admin("republish-admin@x.io")
		owner, ownerID := env.person("republish-owner@x.io")
		teamID := newTeam(t, admin, "Team republish")
		_, token := invite(t, admin, teamID)
		must(t, owner.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		base := "/api/teams/" + teamID
		preset := map[string]any{"kind": "preset", "name": "Daily notes", "data": map[string]any{}}
		refused(t, "member preset naming a model", owner.post(base+"/configs", map[string]any{"kind": "preset", "name": "Direct", "data": map[string]any{"provider": "stub", "model": "m"}}), 400, "invalid_request")
		id := must(t, owner.post(base+"/configs", preset), 201)["id"].(string)
		must(t, admin.send("DELETE", base+"/configs/"+id, nil), 204)
		refused(t, "owner republishing an administrative archive", owner.post(base+"/configs", preset), 409, "asset_restore_forbidden")

		preset["name"] = "Personal notes"
		withdrawn := must(t, owner.post(base+"/configs", preset), 201)["id"].(string)
		must(t, owner.send("DELETE", base+"/configs/"+withdrawn, nil), 204)
		republished := must(t, owner.post(base+"/configs", preset), 201)
		if republished["id"] != withdrawn || republished["version"] != float64(2) {
			t.Fatalf("republishing an owner withdrawal must keep the item: %v", republished)
		}
		must(t, owner.send("DELETE", base+"/configs/"+withdrawn, nil), 204)
		must(t, admin.send("DELETE", base+"/members/"+ownerID, nil), 204)
		_, token = invite(t, admin, teamID)
		must(t, owner.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		refused(t, "a removed member reactivating a withdrawal after rejoining", owner.post(base+"/configs", preset), 409, "asset_restore_forbidden")
	})
}
