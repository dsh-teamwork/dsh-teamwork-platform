package httpapi_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"errors"
	"io"
	"maps"
	"slices"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// skillArchive is a skill's folder as a client packs it: files at the root.
func skillArchive(t *testing.T, files map[string]string) []byte {
	t.Helper()
	var b bytes.Buffer
	gz := gzip.NewWriter(&b)
	tw := tar.NewWriter(gz)
	for name, content := range files {
		if err := tw.WriteHeader(&tar.Header{Name: name, Mode: 0o644, Size: int64(len(content)), Typeflag: tar.TypeReg}); err != nil {
			t.Fatal(err)
		}
		tw.Write([]byte(content))
	}
	tw.Close()
	gz.Close()
	return b.Bytes()
}

const skillManifest = "---\nname: release-notes\ndescription: Write release notes from the merged pull requests.\n---\nRead the merged pull requests, then write the notes.\n"

// A member publishes a skill from an archive they upload; the team reads it
// once published, a computer installs it as any item, and the CLI publishes
// skills alone (docs/tech/team-catalogue.md, ADR 0099).
func TestSkillsArePublishedFromArchives(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		admin := e.admin("skills-admin@x.io")
		author, _ := e.person("skills-author@x.io")
		member, _ := e.person("skills-member@x.io")
		teamID := newTeam(t, admin, "Team skills")
		for _, b := range []*browser{author, member} {
			_, token := invite(t, admin, teamID)
			admitByInvite(t, admin, b, token)
		}
		base := "/api/teams/" + teamID

		archive := skillArchive(t, map[string]string{"SKILL.md": skillManifest, "scripts/collect.sh": "git log --merges\n"})
		uploaded := must(t, author.post(base+"/skill-archives", string(archive)), 201)
		if uploaded["name"] != "release-notes" || len(uploaded["files"].([]any)) != 2 {
			t.Fatalf("upload: %v", uploaded)
		}
		id := uploaded["id"].(string)
		refused(t, "an unpublished archive", member.get(base+"/skill-archives/"+id+"/download"), 404, "skill_not_found")
		data := map[string]any{"archiveId": id, "sha256": uploaded["sha256"], "name": uploaded["name"], "description": uploaded["description"]}
		refused(t, "another's unpublished archive", member.post(base+"/configs", map[string]any{"kind": "skill", "name": "Release notes", "data": data}), 400, "skill_not_found")
		lied := map[string]any{"archiveId": id, "sha256": uploaded["sha256"], "name": "other-name", "description": uploaded["description"]}
		refused(t, "data unlike its archive", author.post(base+"/configs", map[string]any{"kind": "skill", "name": "Release notes", "data": lied}), 400, "skill_mismatch")

		skill := must(t, author.post(base+"/configs", map[string]any{"kind": "skill", "name": "Release notes", "data": data}), 201)
		if files := skill["data"].(map[string]any)["files"].([]any); skill["assetOwnerId"] == nil || len(files) != 2 {
			t.Fatalf("a member's skill is theirs, with its archive's files: %v", skill)
		}
		got := member.get(base + "/skill-archives/" + id + "/download")
		if got.status != 200 || !bytes.Equal(got.body, archive) {
			t.Fatalf("a published archive downloads as uploaded: %d", got.status)
		}
		otherTeam := newTeam(t, admin, "Other skills")
		refused(t, "another team's archive", admin.get("/api/teams/"+otherTeam+"/skill-archives/"+id+"/download"), 404, "skill_not_found")

		// A computer installs a skill as it does any item, and syncs it.
		laptop, _ := e.computerFor(member, "skills-laptop")
		must(t, laptop.send("PUT", base+"/installs/"+skill["id"].(string), map[string]string{"mode": "latest"}), 204)
		found := false
		for _, row := range must(t, laptop.get("/api/configs"), 200)["teams"].([]any)[0].(map[string]any)["configs"].([]any) {
			found = found || row.(map[string]any)["kind"] == "skill"
		}
		if !found {
			t.Fatal("an installed skill is not in the computer's snapshot")
		}

		// The team's own skill exports with its archive beside the manifest.
		adminArchive := skillArchive(t, map[string]string{"SKILL.md": skillManifest})
		own := must(t, admin.post(base+"/skill-archives", string(adminArchive)), 201)
		ownData := map[string]any{"archiveId": own["id"], "sha256": own["sha256"], "name": own["name"], "description": own["description"]}
		teamSkill := must(t, admin.post(base+"/configs", map[string]any{"kind": "skill", "name": "Team release notes", "memberAsset": false, "data": ownData}), 201)
		revisions := jsonArray(t, admin.get(base+"/history?configId="+teamSkill["id"].(string)))
		export := admin.get(base + "/history/" + revisions[0].(map[string]any)["id"].(string) + "/export")
		if export.status != 200 {
			t.Fatalf("export: %d %s", export.status, export.body)
		}
		zr, err := gzip.NewReader(bytes.NewReader(export.body))
		if err != nil {
			t.Fatal(err)
		}
		entries := map[string][]byte{}
		for tr := tar.NewReader(zr); ; {
			h, err := tr.Next()
			if err != nil {
				break
			}
			body, _ := io.ReadAll(tr)
			entries[h.Name] = body
		}
		if !bytes.Equal(entries["skills/"+own["id"].(string)+".tgz"], adminArchive) {
			t.Fatalf("the export holds the skill's archive: %v", slices.Collect(maps.Keys(entries)))
		}

		// The CLI publishes a skill and nothing else.
		cli := e.cliFor(member)
		second := must(t, cli.post(base+"/skill-archives", string(skillArchive(t, map[string]string{"SKILL.md": skillManifest}))), 201)
		mine := map[string]any{"archiveId": second["id"], "sha256": second["sha256"], "name": second["name"], "description": second["description"]}
		must(t, cli.post(base+"/configs", map[string]any{"kind": "skill", "name": "My release notes", "data": mine}), 201)
		refused(t, "a plugin from the CLI", cli.post(base+"/configs", map[string]any{"kind": "plugin", "name": "Planted", "data": map[string]any{"package": "@a/planted", "version": "1.0.0"}}), 403, "cli_forbidden")
		if r := cli.get(base + "/skill-archives/" + id + "/download"); r.status != 200 {
			t.Fatalf("the CLI downloads a published skill: %d", r.status)
		}

		// An admin's CLI is a member's: it publishes into the admin's own name,
		// whatever it asks, and never edits the team's own skill.
		adminCLI := e.cliFor(admin)
		third := must(t, adminCLI.post(base+"/skill-archives", string(skillArchive(t, map[string]string{"SKILL.md": skillManifest}))), 201)
		theirs := map[string]any{"archiveId": third["id"], "sha256": third["sha256"], "name": third["name"], "description": third["description"]}
		published := must(t, adminCLI.post(base+"/configs", map[string]any{"kind": "skill", "name": "Admin's notes", "memberAsset": false, "data": theirs}), 201)
		if published["assetOwnerId"] == nil || published["assetOwnerId"] == "" {
			t.Fatalf("an admin's CLI published in the team's name: %v", published)
		}
		refused(t, "the team's skill from an admin's CLI", adminCLI.send("PATCH", base+"/configs/"+teamSkill["id"].(string),
			map[string]any{"kind": "skill", "name": "Team release notes", "version": teamSkill["version"], "data": theirs}), 403, "config_owned")
	})
}

// errorCode is a refusal's code, or "" for none.
func errorCode(err error) string {
	var refusal *wire.Error
	if errors.As(err, &refusal) {
		return refusal.Code
	}
	return ""
}

func gzipped(t *testing.T, data []byte) []byte {
	var b bytes.Buffer
	gz := gzip.NewWriter(&b)
	if _, err := gz.Write(data); err != nil {
		t.Fatal(err)
	}
	gz.Close()
	return b.Bytes()
}

func TestUnsafeSkillArchives(t *testing.T) {
	// Each refusal's code says what is wrong, so a form can name the field.
	cases := map[string]struct {
		files map[string]string
		code  string
	}{
		"no SKILL.md":       {map[string]string{"README.md": "hello"}, "invalid_skill"},
		"no front matter":   {map[string]string{"SKILL.md": "Just text"}, "invalid_skill_name"},
		"a bad name":        {map[string]string{"SKILL.md": "---\nname: Release Notes\ndescription: x\n---\n"}, "invalid_skill_name"},
		"no description":    {map[string]string{"SKILL.md": "---\nname: notes\n---\n"}, "invalid_skill_description"},
		"a reserved name":   {map[string]string{"SKILL.md": "---\nname: teamwork-research\ndescription: x\n---\n"}, "invalid_skill_name"},
		"a path outside":    {map[string]string{"SKILL.md": skillManifest, "../outside": "x"}, "unsafe_skill"},
		"an absolute path":  {map[string]string{"SKILL.md": skillManifest, "/etc/x": "x"}, "unsafe_skill"},
		"a credential file": {map[string]string{"SKILL.md": skillManifest, ".env": "TOKEN=x"}, "unsafe_skill"},
		"a private key":     {map[string]string{"SKILL.md": skillManifest, "notes.txt": "-----BEGIN PRIVATE KEY-----"}, "unsafe_skill"},
	}
	for name, c := range cases {
		if _, _, _, err := team.InspectSkill(bytes.NewReader(skillArchive(t, c.files))); errorCode(err) != c.code {
			t.Errorf("an archive with %s: %v, want %s", name, err, c.code)
		}
	}
	for name, archive := range map[string][]byte{"a zip": []byte("PK\x03\x04 not gzip"), "gzip that is no tar": gzipped(t, []byte("plain text, not a tar header at all, but long enough"))} {
		if _, _, _, err := team.InspectSkill(bytes.NewReader(archive)); errorCode(err) != "invalid_skill_format" {
			t.Errorf("%s: %v", name, err)
		}
	}
	var b bytes.Buffer
	gz := gzip.NewWriter(&b)
	tw := tar.NewWriter(gz)
	tw.WriteHeader(&tar.Header{Name: "SKILL.md", Mode: 0o644, Size: int64(len(skillManifest)), Typeflag: tar.TypeReg})
	tw.Write([]byte(skillManifest))
	tw.WriteHeader(&tar.Header{Name: "link", Linkname: "/etc/passwd", Typeflag: tar.TypeSymlink})
	tw.Close()
	gz.Close()
	if _, _, _, err := team.InspectSkill(&b); err == nil {
		t.Error("accepted a link")
	}
	if name, _, _, err := team.InspectSkill(bytes.NewReader(skillArchive(t, map[string]string{"SKILL.md": skillManifest}))); err != nil || name != "release-notes" {
		t.Fatalf("refused a plain skill: %v", err)
	}
}

// An agent that is no computer's, such as a closed edition's team assistant,
// offers a team's recommended skills, each at the version an admin
// recommends, and reads its archive with a computer token for that team.
func TestRecommendedSkillsAndAComputerTokensArchive(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{objects: objectstore.Local{Dir: t.TempDir()}})
		admin := e.admin("recommend-admin@x.io")
		member, memberID := e.person("recommend-member@x.io")
		_, outsiderID := e.person("recommend-outsider@x.io")
		teamID := newTeam(t, admin, "Team recommended")
		_, token := invite(t, admin, teamID)
		admitByInvite(t, admin, member, token)
		base := "/api/teams/" + teamID
		publish := func(name string, files map[string]string) (map[string]any, map[string]any) {
			up := must(t, admin.post(base+"/skill-archives", string(skillArchive(t, files))), 201)
			data := map[string]any{"archiveId": up["id"], "sha256": up["sha256"], "name": up["name"], "description": up["description"]}
			return up, must(t, admin.post(base+"/configs", map[string]any{"kind": "skill", "name": name, "memberAsset": false, "data": data}), 201)
		}

		first, notes := publish("Release notes", map[string]string{"SKILL.md": skillManifest})
		id := notes["id"].(string)
		must(t, admin.send("PUT", base+"/recommendations/"+id, map[string]int{"version": 1}), 204)
		second := must(t, admin.post(base+"/skill-archives", string(skillArchive(t, map[string]string{"SKILL.md": skillManifest, "notes.md": "v2"}))), 201)
		must(t, admin.send("PATCH", base+"/configs/"+id, map[string]any{"kind": "skill", "name": "Release notes", "version": 1,
			"data": map[string]any{"archiveId": second["id"], "sha256": second["sha256"], "name": second["name"], "description": second["description"]}}), 200)
		publish("Unrecommended", map[string]string{"SKILL.md": skillManifest})
		_, gone := publish("Withdrawn", map[string]string{"SKILL.md": skillManifest})
		must(t, admin.send("PUT", base+"/recommendations/"+gone["id"].(string), map[string]int{"version": 1}), 204)
		must(t, admin.send("DELETE", base+"/configs/"+gone["id"].(string), nil), 204)

		teams := &team.Service{DB: d.Client}
		ctx := context.Background()
		got, err := teams.RecommendedSkills(ctx, memberID, teamID)
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 1 || got[0].Version != 1 || got[0].ArchiveID != first["id"] || got[0].Name != "release-notes" || len(got[0].Files) != 1 {
			t.Fatalf("the recommended skills at their recommended version: %+v", got)
		}
		var refusal *wire.Error
		if _, err := teams.RecommendedSkills(ctx, outsiderID, teamID); !errors.As(err, &refusal) || refusal.Code != "team_not_found" {
			t.Fatalf("an outsider: %v", err)
		}

		// The member's computer token for this team reads the archive, and
		// one for another team is refused it.
		seal := func(team string) *plugin {
			tok, _, err := auth.NewSealer(secret, nil).Seal(auth.ComputerBearer, auth.Claims{Sub: memberID, Via: "computer", Team: team, Host: "assistant"}, time.Hour)
			if err != nil {
				t.Fatal(err)
			}
			return &plugin{e: e, token: tok}
		}
		download := base + "/skill-archives/" + got[0].ArchiveID + "/download"
		if r := seal(teamID).get(download); r.status != 200 || len(r.body) == 0 {
			t.Fatalf("a computer token for its team: %d %s", r.status, r.body)
		}
		other := newTeam(t, admin, "Other recommended")
		_, token = invite(t, admin, other)
		admitByInvite(t, admin, member, token)
		if r := seal(other).get(download); r.status != 403 && r.status != 404 {
			t.Fatalf("a computer token for another team: %d %s", r.status, r.body)
		}
	})
}
