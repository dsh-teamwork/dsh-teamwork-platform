package team

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io/fs"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifact"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/assetinstall"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgecomment"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeproposal"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespacemember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamconfig"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

func TestSystemTeamAndJoinMember(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		var changes []edition.TeamChange
		s := &Service{DB: d.Client, Changed: func(_ context.Context, _ *ent.Client, change edition.TeamChange) error {
			changes = append(changes, change)
			return nil
		}}
		created, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "DSH Teamwork", Name: "Whale Studio", Locale: "en"})
		if err != nil {
			t.Fatal(err)
		}
		again, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "DSH Teamwork", Name: "Whale Studio", Locale: "en"})
		if err != nil || again.ID != created.ID {
			t.Fatalf("idempotent create: %#v, %v", again, err)
		}
		if n, _ := d.Client.Team.Query().Count(ctx); n != 1 {
			t.Fatalf("teams after repeated create: %d", n)
		}
		owner, err := d.Client.User.Get(ctx, created.OwnerID)
		if err != nil || owner.Email != nil {
			t.Fatalf("system owner: %#v, %v", owner, err)
		}
		if len(changes) != 1 || changes[0].Kind != edition.TeamCreated || !changes[0].System {
			t.Fatalf("creation events: %#v", changes)
		}
		assistant, err := d.Client.TeamConfig.Query().Where(teamconfig.TeamID(created.ID), teamconfig.KindEQ(teamconfig.KindPreset)).Count(ctx)
		if err != nil || assistant != 1 {
			t.Fatalf("built-in assistant: %d, %v", assistant, err)
		}

		user := d.Client.User.Create().SetEmail("member@example.test").SaveX(ctx)
		joined, err := s.JoinMember(ctx, user.ID, created.ID)
		if err != nil || !joined {
			t.Fatalf("join: %v, %v", joined, err)
		}
		joined, err = s.JoinMember(ctx, user.ID, created.ID)
		if err != nil || joined {
			t.Fatalf("repeated join: %v, %v", joined, err)
		}
		m, err := d.Client.Membership.Query().Where(membership.TeamID(created.ID), membership.UserID(user.ID)).Only(ctx)
		if err != nil || m.Role != membership.RoleMember {
			t.Fatalf("membership: %#v, %v", m, err)
		}
		if _, err := s.RequireMembership(ctx, user.ID, created.ID, true); err == nil {
			t.Fatal("ordinary member passed an administrator check")
		}
		if len(changes) != 2 || changes[1].Kind != edition.MemberJoined || !changes[1].System {
			t.Fatalf("join events: %#v", changes)
		}

		if _, err := s.CreateTeam(ctx, user.ID, wire.CreateTeam{Name: "Own team"}, "en"); err != nil {
			t.Fatal(err)
		}
		if len(changes) != 3 || changes[2].System {
			t.Fatalf("personal creation was marked system: %#v", changes)
		}
		personal := d.Client.User.Create().SetID("external-user").SaveX(ctx)
		d.Client.Identity.Create().SetProvider("feishu").SetSubject("subject").SetUserID(personal.ID).ExecX(ctx)
		if _, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "not-system", OwnerID: personal.ID, OwnerName: "Person", Name: "Bad", Locale: "en"}); err == nil {
			t.Fatal("an account with a sign-in door became a system owner")
		}
		if _, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "../bad", OwnerID: "system-user", OwnerName: "System", Name: "Bad", Locale: "en"}); err == nil {
			t.Fatal("an unsafe team id was accepted")
		}
	})
}

func TestResetTeamContentPreservesScopeAndMembership(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		store := objectstore.Local{Dir: t.TempDir()}
		s := &Service{DB: d.Client, Objects: store}
		demo, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "DSH Teamwork", Name: "Whale Studio", Locale: "en"})
		if err != nil {
			t.Fatal(err)
		}
		user := d.Client.User.Create().SetEmail("member@example.test").SaveX(ctx)
		if _, err := s.JoinMember(ctx, user.ID, demo.ID); err != nil {
			t.Fatal(err)
		}
		other, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "other", OwnerID: "other-owner", OwnerName: "Other", Name: "Other", Locale: "en"})
		if err != nil {
			t.Fatal(err)
		}
		seed := testSeed()
		if _, err := s.ResetTeamContent(ctx, demo.ID, demo.OwnerID, seed); err != nil {
			t.Fatal(err)
		}

		model := d.Client.TeamConfig.Create().SetTeamID(demo.ID).SetKind(teamconfig.KindModel).SetName("Hosted").
			SetData(json.RawMessage(`{"provider":"hosted","model":"deepseek-flash"}`)).SaveX(ctx)
		if _, err := s.CreateConfig(ctx, user.ID, demo.ID, "", wire.ConfigInput{Kind: "preset", Name: "Member preset", Data: json.RawMessage(`{}`)}, false); err != nil {
			t.Fatal(err)
		}
		d.Client.AssetInstall.Create().SetTeamID(demo.ID).SetUserID(user.ID).SetConfigID(seed.Configs[0].ID).SetHostID("laptop").SetMode(assetinstall.ModeLatest).SaveX(ctx)
		d.Client.ResourceSubmission.Create().SetTeamID(demo.ID).SetAuthorID(user.ID).SetConfigID(seed.Configs[0].ID).
			SetProposal(json.RawMessage(`{}`)).SaveX(ctx)
		d.Client.ResourceSubmission.Create().SetTeamID(other.ID).SetAuthorID(other.OwnerID).SetConfigID(seed.Configs[0].ID).
			SetProposal(json.RawMessage(`{}`)).SaveX(ctx)
		d.Client.PluginPackage.Create().SetTeamID(demo.ID).SetAuthorID(user.ID).SetPackage("member-package").SetVersion("1.0.0").
			SetSha256("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").SetSize(1).SetFiles([]string{"index.js"}).SaveX(ctx)
		d.Client.PluginPackage.Create().SetTeamID(other.ID).SetAuthorID(other.OwnerID).SetPackage("other-package").SetVersion("1.0.0").
			SetSha256("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb").SetSize(1).SetFiles([]string{"index.js"}).SaveX(ctx)

		userObject := putTestObject(t, ctx, store, demo.ID, "pages", []byte("member artifact"))
		makeTestArtifact(t, ctx, d.Client, demo.ID, user.ID, "member-artifact", userObject)
		otherObject := putTestObject(t, ctx, store, other.ID, "pages", []byte("other artifact"))
		makeTestArtifact(t, ctx, d.Client, other.ID, other.OwnerID, "other-artifact", otherObject)
		attachmentObject := putTestObject(t, ctx, store, demo.ID, "knowledge", []byte("attachment"))
		documentID := seed.Spaces[0].Documents[0].ID
		d.Client.KnowledgeAttachment.Create().SetTeamID(demo.ID).SetDocumentID(documentID).SetName("notes.txt").
			SetContentType("text/plain").SetSize(10).SetDigest(attachmentObject).SetCreatedBy(user.ID).SaveX(ctx)
		d.Client.KnowledgeComment.Create().SetTeamID(demo.ID).SetDocumentID(documentID).SetAuthorID(user.ID).SetVersion(1).SetBody("comment").SaveX(ctx)
		d.Client.KnowledgeProposal.Create().SetTeamID(demo.ID).SetDocumentID(documentID).SetBaseVersion(1).
			SetAuthorID(user.ID).SetText("proposal").SaveX(ctx)

		if _, err := s.ResetTeamContent(ctx, demo.ID, demo.OwnerID, seed); err != nil {
			t.Fatal(err)
		}
		if n, _ := d.Client.Membership.Query().Where(membership.TeamID(demo.ID)).Count(ctx); n != 2 {
			t.Fatalf("demo memberships changed: %d", n)
		}
		if _, err := d.Client.TeamConfig.Get(ctx, model.ID); err != nil {
			t.Fatalf("model was reset: %v", err)
		}
		if n, _ := d.Client.TeamConfig.Query().Where(teamconfig.TeamID(demo.ID), teamconfig.KindEQ(teamconfig.KindPreset)).Count(ctx); n != 2 {
			t.Fatalf("expected assistant and seed preset, got %d", n)
		}
		if n, _ := d.Client.Artifact.Query().Where(artifact.TeamID(demo.ID)).Count(ctx); n != 1 {
			t.Fatalf("demo artifacts: %d", n)
		}
		// Only the seed's own thread, its reply and its proposal remain.
		if n, _ := d.Client.KnowledgeComment.Query().Where(knowledgecomment.TeamID(demo.ID), knowledgecomment.AuthorID(demo.OwnerID)).Count(ctx); n != 2 {
			t.Fatalf("seeded comments: %d", n)
		}
		if n, _ := d.Client.KnowledgeComment.Query().Where(knowledgecomment.TeamID(demo.ID)).Count(ctx); n != 2 {
			t.Fatalf("comments survived: %d", n)
		}
		proposals := d.Client.KnowledgeProposal.Query().Where(knowledgeproposal.TeamID(demo.ID)).AllX(ctx)
		if len(proposals) != 1 || proposals[0].Actor != knowledgeproposal.ActorAgent || proposals[0].State != knowledgeproposal.StatePending || proposals[0].BaseVersion != 2 {
			t.Fatalf("proposals: %+v", proposals)
		}
		assertSeededHistory(t, ctx, d.Client, seed)
		if n, _ := d.Client.AssetInstall.Query().Where(assetinstall.TeamID(demo.ID)).Count(ctx); n != 0 {
			t.Fatalf("installs survived: %d", n)
		}
		if n, _ := d.Client.PluginPackage.Query().Count(ctx); n != 1 {
			t.Fatalf("packages outside team were changed: %d", n)
		}
		if n, _ := d.Client.ResourceSubmission.Query().Count(ctx); n != 1 {
			t.Fatalf("submissions outside team were changed: %d", n)
		}
		if n, _ := d.Client.Artifact.Query().Where(artifact.TeamID(other.ID)).Count(ctx); n != 1 {
			t.Fatalf("other team's artifact changed: %d", n)
		}
		assertObject(t, ctx, store, demo.ID, "pages", userObject, false)
		assertObject(t, ctx, store, demo.ID, "knowledge", attachmentObject, false)
		assertObject(t, ctx, store, other.ID, "pages", otherObject, true)
		for _, v := range seed.Artifacts[0].Versions {
			assertObject(t, ctx, store, demo.ID, "pages", digestForTest(v.Content), true)
		}

		if _, err := s.ResetTeamContent(ctx, demo.ID, demo.OwnerID, seed); err != nil {
			t.Fatal(err)
		}
		if n, _ := d.Client.Artifact.Query().Where(artifact.TeamID(demo.ID)).Count(ctx); n != 1 {
			t.Fatalf("repeated reset changed artifacts: %d", n)
		}
		// The member who joined before the seed edits it; so does one who joins
		// after, and one who comes back to the team they had left.
		assertEditor(t, ctx, d.Client, seed, user.ID)
		late := d.Client.User.Create().SetEmail("late@example.test").SaveX(ctx)
		if _, err := s.JoinMember(ctx, late.ID, demo.ID); err != nil {
			t.Fatal(err)
		}
		assertEditor(t, ctx, d.Client, seed, late.ID)
		d.Client.Membership.Delete().Where(membership.TeamID(demo.ID), membership.UserID(late.ID)).ExecX(ctx)
		if joined, err := s.JoinMember(ctx, late.ID, demo.ID); err != nil || !joined {
			t.Fatalf("rejoin: %v, %v", joined, err)
		}
		assertEditor(t, ctx, d.Client, seed, late.ID)
		if n, _ := d.Client.KnowledgeSpaceMember.Query().Where(knowledgespacemember.UserID(demo.OwnerID)).Count(ctx); n != 0 {
			t.Fatalf("the admin was listed as an editor: %d", n)
		}
		current, err := d.Client.Team.Get(ctx, demo.ID)
		if err != nil || current.ContentGeneration != 3 {
			t.Fatalf("reset generations: %d, %v", current.ContentGeneration, err)
		}

		// Preserving published content replaces the business data alone: the
		// member's artifact, comment, proposal and attachment all stay.
		keptObject := putTestObject(t, ctx, store, demo.ID, "pages", []byte("kept artifact"))
		makeTestArtifact(t, ctx, d.Client, demo.ID, user.ID, "kept-artifact", keptObject)
		keptAttachment := putTestObject(t, ctx, store, demo.ID, "knowledge", []byte("kept attachment"))
		d.Client.KnowledgeAttachment.Create().SetTeamID(demo.ID).SetDocumentID(documentID).SetName("kept.txt").
			SetContentType("text/plain").SetSize(15).SetDigest(keptAttachment).SetCreatedBy(user.ID).SaveX(ctx)
		d.Client.KnowledgeComment.Create().SetTeamID(demo.ID).SetDocumentID(documentID).SetAuthorID(user.ID).SetVersion(1).SetBody("kept").SaveX(ctx)
		d.Client.KnowledgeProposal.Create().SetTeamID(demo.ID).SetDocumentID(documentID).SetBaseVersion(1).
			SetAuthorID(user.ID).SetText("kept proposal").SaveX(ctx)
		if _, err := s.CreateConfig(ctx, user.ID, demo.ID, "", wire.ConfigInput{Kind: "preset", Name: "Member preset", Data: json.RawMessage(`{}`)}, false); err != nil {
			t.Fatal(err)
		}
		d.Client.AssetInstall.Create().SetTeamID(demo.ID).SetUserID(user.ID).SetConfigID(seed.Configs[0].ID).SetHostID("laptop").SetMode(assetinstall.ModeLatest).SaveX(ctx)
		seed.PreservePublishedContent = true
		if _, err := s.ResetTeamContent(ctx, demo.ID, demo.OwnerID, seed); err != nil {
			t.Fatal(err)
		}
		if n, _ := d.Client.Artifact.Query().Where(artifact.TeamID(demo.ID)).Count(ctx); n != 2 {
			t.Fatalf("preserved artifacts: %d", n)
		}
		if n, _ := d.Client.KnowledgeComment.Query().Where(knowledgecomment.TeamID(demo.ID)).Count(ctx); n != 3 {
			t.Fatalf("preserved comments: %d", n)
		}
		if n, _ := d.Client.KnowledgeProposal.Query().Where(knowledgeproposal.TeamID(demo.ID)).Count(ctx); n != 2 {
			t.Fatalf("preserved proposals: %d", n)
		}
		assertObject(t, ctx, store, demo.ID, "pages", keptObject, true)
		assertObject(t, ctx, store, demo.ID, "knowledge", keptAttachment, true)
		if n, _ := d.Client.TeamConfig.Query().Where(teamconfig.TeamID(demo.ID), teamconfig.KindEQ(teamconfig.KindPreset)).Count(ctx); n != 2 {
			t.Fatalf("the member preset survived a preserving reset: %d", n)
		}
		if n, _ := d.Client.AssetInstall.Query().Where(assetinstall.TeamID(demo.ID)).Count(ctx); n != 0 {
			t.Fatalf("installs survived a preserving reset: %d", n)
		}
		assertEditor(t, ctx, d.Client, seed, user.ID)
	})
}

func TestResetTeamContentRollsBackInvalidContent(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		store := objectstore.Local{Dir: t.TempDir()}
		s := &Service{DB: d.Client, Objects: store}
		demo, err := s.CreateSystemTeam(ctx, edition.SystemTeamInput{ID: "demo", OwnerID: "demo-owner", OwnerName: "DSH Teamwork", Name: "Whale Studio", Locale: "en"})
		if err != nil {
			t.Fatal(err)
		}
		seed := testSeed()
		if _, err := s.ResetTeamContent(ctx, demo.ID, demo.OwnerID, seed); err != nil {
			t.Fatal(err)
		}
		invalid := testSeed()
		invalid.Configs[0].Data = json.RawMessage(`{"sandbox":"no-network"}`)
		if _, err := s.ResetTeamContent(ctx, demo.ID, demo.OwnerID, invalid); err == nil {
			t.Fatal("an invalid preset was accepted")
		}
		document, err := d.Client.KnowledgeDocument.Get(ctx, seed.Spaces[0].Documents[0].ID)
		if err != nil || document.Title != seed.Spaces[0].Documents[0].Title {
			t.Fatalf("previous seed was not rolled back: %#v, %v", document, err)
		}
	})
}

func testSeed() edition.TeamSeed {
	return edition.TeamSeed{Version: 1,
		Configs: []edition.TeamConfigSeed{{ID: "seed-preset", Kind: "preset", Name: "Weekly report", Data: json.RawMessage(`{}`)}},
		Spaces: []edition.KnowledgeSpaceSeed{{ID: "seed-space", Name: "Studio", Templates: "seed-templates", Edits: "review",
			Folders: []edition.KnowledgeFolderSeed{{ID: "seed-decisions", Name: "Decisions"}, {ID: "seed-templates", Parent: "seed-decisions", Name: "Templates"}},
			Documents: []edition.KnowledgeDocumentSeed{{ID: "seed-document", Folder: "seed-decisions", Title: "Overview",
				Versions: []edition.KnowledgeVersionSeed{{Text: "# Overview"}, {Note: "Add the goal", Text: "---\nicon: tw:whale\n---\n# Overview\n\n## Goal\n\nShip the brief."}},
				Comments: []edition.KnowledgeCommentSeed{{Quote: "Ship the brief.", Anchor: "goal", Body: "By Friday?", Replies: []string{"Yes."}}},
				Proposal: &edition.KnowledgeProposalSeed{Note: "Name the owner", Text: "# Overview\n\nOwned by the studio."}}}}},
		Artifacts: []edition.ArtifactSeed{{ID: "seed-artifact", Kind: "html", Title: "Dashboard", Versions: []edition.ArtifactVersionSeed{
			{Content: []byte("<!doctype html><title>Demo</title>")}, {Note: "Add the chart", Content: []byte("<!doctype html><title>Demo</title><p>chart")}}}},
	}
}

// assertSeededHistory checks what a seed with histories restores: each
// version numbered from the seed's Version, oldest first and dated so, the
// current one last, a document in its folder with its front matter's icon,
// and the space's templates folder.
func assertSeededHistory(t *testing.T, ctx context.Context, client *ent.Client, seed edition.TeamSeed) {
	t.Helper()
	if space := client.KnowledgeSpace.GetX(ctx, "seed-space"); space.Edits != "review" {
		t.Fatalf("space edits: %s", space.Edits)
	}
	document := client.KnowledgeDocument.GetX(ctx, "seed-document")
	if document.CurrentVersion != 2 || document.FolderID != "seed-decisions" || document.Icon != "tw:whale" {
		t.Fatalf("document: %+v", document)
	}
	versions := client.KnowledgeVersion.Query().Where(knowledgeversion.DocumentID(document.ID)).Order(ent.Asc(knowledgeversion.FieldNumber)).AllX(ctx)
	if len(versions) != 2 || versions[0].Number != 1 || versions[1].Text != seed.Spaces[0].Documents[0].Versions[1].Text ||
		versions[0].Note != "Official seed" || versions[1].Note != "Add the goal" || !versions[0].CreatedAt.Before(versions[1].CreatedAt) {
		t.Fatalf("versions: %+v", versions)
	}
	if space := client.KnowledgeSpace.GetX(ctx, "seed-space"); space.TemplatesFolderID != "seed-templates" {
		t.Fatalf("templates folder: %q", space.TemplatesFolderID)
	}
	if folder := client.KnowledgeFolder.GetX(ctx, "seed-templates"); folder.ParentID != "seed-decisions" {
		t.Fatalf("folder parent: %q", folder.ParentID)
	}
	a := client.Artifact.GetX(ctx, "seed-artifact")
	if a.CurrentVersion != 2 || client.ArtifactVersion.Query().Where(artifactversion.ArtifactID(a.ID)).CountX(ctx) != 2 {
		t.Fatalf("artifact versions: %+v", a)
	}
}

// A seed that names what it does not hold is refused before anything is
// replaced.
func TestResetTeamContentRefusesAnInconsistentSeed(t *testing.T) {
	for name, change := range map[string]func(*edition.TeamSeed){
		"unknown folder":      func(s *edition.TeamSeed) { s.Spaces[0].Documents[0].Folder = "missing" },
		"templates not there": func(s *edition.TeamSeed) { s.Spaces[0].Templates = "missing" },
		"child before parent": func(s *edition.TeamSeed) {
			f := s.Spaces[0].Folders
			s.Spaces[0].Folders = []edition.KnowledgeFolderSeed{f[1], f[0]}
		},
		"no version":          func(s *edition.TeamSeed) { s.Spaces[0].Documents[0].Versions = nil },
		"edits unnamed":       func(s *edition.TeamSeed) { s.Spaces[0].Edits = "" },
		"empty comment":       func(s *edition.TeamSeed) { s.Spaces[0].Documents[0].Comments[0].Replies = []string{" "} },
		"no artifact version": func(s *edition.TeamSeed) { s.Artifacts[0].Versions = nil },
	} {
		seed := testSeed()
		change(&seed)
		if _, _, err := prepareSeed(seed); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	if _, _, err := prepareSeed(testSeed()); err != nil {
		t.Fatalf("the test seed: %v", err)
	}
}

func digestForTest(content []byte) string {
	sum := sha256.Sum256(content)
	return base64.RawURLEncoding.EncodeToString(sum[:24])
}

func putTestObject(t *testing.T, ctx context.Context, store objectstore.Local, teamID, kind string, content []byte) string {
	t.Helper()
	digest := digestForTest(content)
	if err := store.PutObject(ctx, teamID, kind, digest, bytes.NewReader(content), int64(len(content))); err != nil {
		t.Fatal(err)
	}
	return digest
}

func makeTestArtifact(t *testing.T, ctx context.Context, client *ent.Client, teamID, ownerID, id, digest string) {
	t.Helper()
	a := client.Artifact.Create().SetID(id).SetTeamID(teamID).SetOwnerID(ownerID).SetKind(artifact.KindHTML).
		SetTitle(id).SetSharing(artifact.SharingTeam).SetCurrentVersion(1).SaveX(ctx)
	v := client.ArtifactVersion.Create().SetArtifactID(a.ID).SetNumber(1).SetAuthorID(ownerID).SetSize(1).SaveX(ctx)
	client.ArtifactFile.Create().SetVersionID(v.ID).SetTeamID(teamID).SetPath("index.html").SetContentType("text/html").SetSize(1).SetDigest(digest).ExecX(ctx)
}

func assertObject(t *testing.T, ctx context.Context, store objectstore.Local, teamID, kind, digest string, want bool) {
	t.Helper()
	body, err := store.OpenObject(ctx, teamID, kind, digest)
	if err == nil {
		body.Close()
	}
	if want && err != nil {
		t.Fatalf("object %s is missing: %v", digest, err)
	}
	if !want && !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("object %s survives or returned the wrong error: %v", digest, err)
	}
}

func assertEditor(t *testing.T, ctx context.Context, db *ent.Client, seed edition.TeamSeed, userID string) {
	t.Helper()
	for _, space := range seed.Spaces {
		row, err := db.KnowledgeSpaceMember.Query().Where(knowledgespacemember.SpaceID(space.ID), knowledgespacemember.UserID(userID)).Only(ctx)
		if err != nil || row.Role != knowledgespacemember.RoleEditor {
			t.Fatalf("%s in %s: %+v, %v", userID, space.ID, row, err)
		}
	}
}
