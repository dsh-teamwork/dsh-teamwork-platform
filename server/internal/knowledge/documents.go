package knowledge

import (
	"context"
	"net/http"
	"regexp"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/agentops"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/activity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeattachment"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgedocument"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgefolder"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgemention"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge/frontmatter"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Person is someone a document names: a version's or a proposal's author.
type Person struct {
	ID   string  `json:"id"`
	Name *string `json:"name"`
	// Handle is how teammates name them; never their email, which is theirs
	// alone (ADR 0088).
	Handle string `json:"handle"`
	// Image is their picture, an uploaded avatar's address or Google's (ADR 0085), so a client draws them as the
	// account draws itself.
	Image *string `json:"image"`
}

// VersionView is one version as a document lists it, with where its text
// came from.
type VersionView struct {
	Number int    `json:"number"`
	Author Person `json:"author"`
	origin.Origin
	Note      string `json:"note"`
	CreatedAt string `json:"createdAt"`
}

// versionOrigin is where a version's text came from.
func versionOrigin(v *ent.KnowledgeVersion) origin.Origin {
	return origin.Origin{Actor: string(v.Actor), Client: string(v.Client), Computer: v.Computer, Session: v.SessionID}
}

// Document is one document: where it is, its versions newest first, and the
// text of the version asked for.
type Document struct {
	Revision string `json:"revision"`
	DocumentSummary
	SpaceID string `json:"spaceId"`
	// Archived is whether it is in the archive, read-only (ADR 0102); an
	// editor of its space may then restore it (CanRestore), not edit it.
	Archived   bool          `json:"archived"`
	CanEdit    bool          `json:"canEdit"`
	CanRestore bool          `json:"canRestore"`
	Version    int           `json:"version"`
	Text       string        `json:"text"`
	Versions   []VersionView `json:"versions"`
	// Attachments are the files the document may name, every version alike.
	Attachments []Attachment `json:"attachments"`
	// Backlinks are the documents the caller reads whose current text links
	// here, whichever version is asked for.
	Backlinks []Backlink `json:"backlinks"`
}

// DocumentInput makes a document.
type DocumentInput struct {
	SpaceID  string `json:"spaceId"`
	FolderID string `json:"folderId"`
	Title    string `json:"title"`
	Text     string `json:"text"`
	Note     string `json:"note"`
}

// VersionInput is a new text on top of BaseVersion.
type VersionInput struct {
	BaseVersion int    `json:"baseVersion"`
	Text        string `json:"text"`
	Note        string `json:"note"`
}

// DocumentPatch renames or moves a document within its space.
type DocumentPatch struct {
	Title    *string `json:"title"`
	FolderID *string `json:"folderId"`
}

// document is a document of teamID the caller reads, and their standing to
// its space.
func (s *Service) document(ctx context.Context, c Caller, teamID, documentID string) (*ent.KnowledgeDocument, access, error) {
	return s.documentAccess(ctx, c, teamID, documentID, false)
}

func (s *Service) documentAccess(ctx context.Context, c Caller, teamID, documentID string, includeArchived bool) (*ent.KnowledgeDocument, access, error) {
	query := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.ID(documentID), knowledgedocument.TeamID(teamID))
	if !includeArchived {
		query.Where(knowledgedocument.DeletedAtIsNil())
	}
	d, err := query.Only(ctx)
	if ent.IsNotFound(err) {
		// A team the caller is not in answers as a team, not as a document.
		if _, err := s.member(ctx, c, teamID); err != nil {
			return nil, access{}, err
		}
		return nil, access{}, notFound()
	}
	if err != nil {
		return nil, access{}, err
	}
	a, err := s.space(ctx, c, teamID, d.SpaceID)
	if err != nil {
		return nil, access{}, err
	}
	return d, a, nil
}

func (s *Service) inFolder(ctx context.Context, spaceID, folderID string) error {
	if folderID == "" {
		return nil
	}
	ok, err := s.DB.KnowledgeFolder.Query().Where(knowledgefolder.ID(folderID), knowledgefolder.SpaceID(spaceID)).Exist(ctx)
	if err != nil {
		return err
	}
	if !ok {
		return notFound()
	}
	return nil
}

// CreateDocument makes a document and its version 1; an editor's.
func (s *Service) CreateDocument(ctx context.Context, c Caller, teamID string, in DocumentInput) (Document, error) {
	if _, err := s.editing(ctx, c, teamID, in.SpaceID); err != nil {
		return Document{}, err
	}
	title, err := name(in.Title, 120, "title")
	if err != nil {
		return Document{}, err
	}
	n, err := note(in.Note)
	if err != nil {
		return Document{}, err
	}
	if err := text(in.Text); err != nil {
		return Document{}, err
	}
	if err := s.inFolder(ctx, in.SpaceID, in.FolderID); err != nil {
		return Document{}, err
	}
	var d *ent.KnowledgeDocument
	if err := s.inTx(ctx, func(tx *ent.Tx) error {
		d, err = makeDocument(ctx, tx, teamID, in.SpaceID, in.FolderID, title, in.Text, n, c.UserID, c.Origin, s.now())
		return err
	}); err != nil {
		return Document{}, err
	}
	return s.Get(ctx, c, teamID, d.ID, 0)
}

// makeDocument makes a document and its version 1 by author, in a caller's
// transaction; a title its folder already holds is knowledge_name_taken.
func makeDocument(ctx context.Context, tx *ent.Tx, teamID, spaceID, folderID, title, body, n, author string, from origin.Origin, at time.Time) (*ent.KnowledgeDocument, error) {
	d, err := tx.KnowledgeDocument.Create().SetTeamID(teamID).SetSpaceID(spaceID).SetFolderID(folderID).
		SetTitle(title).SetIcon(frontmatter.Icon(body)).SetCurrentVersion(1).SetUpdatedAt(at).Save(ctx)
	if ent.IsConstraintError(err) {
		return nil, taken()
	}
	if err != nil {
		return nil, err
	}
	if err := newVersion(tx, d.ID, 1, author, from).SetNote(n).SetText(body).SetCreatedAt(at).Exec(ctx); err != nil {
		return nil, err
	}
	return d, syncMentions(ctx, tx, d.ID, 0, body, at)
}

var mentionLink = regexp.MustCompile(`@\[[^\]\n]*\]\(([a-zA-Z0-9_-]{1,32})\)`)

// syncMentions runs in the version transaction. Keep an existing mention's
// time even when its label changes; a removal followed by a new link starts
// it again. Only actual teammates can be added, never arbitrary Markdown ids.
func syncMentions(ctx context.Context, tx *ent.Tx, documentID string, base int, body string, at time.Time) error {
	current, err := tx.KnowledgeMention.Query().Where(knowledgemention.DocumentID(documentID)).All(ctx)
	if err != nil {
		return err
	}
	added := map[string]bool{}
	for _, match := range mentionLink.FindAllStringSubmatch(body, -1) {
		added[match[1]] = true
	}
	var removed []string
	for _, m := range current {
		if !added[m.UserID] {
			removed = append(removed, m.ID)
		}
		delete(added, m.UserID)
	}
	if len(removed) != 0 {
		if _, err := tx.KnowledgeMention.Delete().Where(knowledgemention.IDIn(removed...)).Exec(ctx); err != nil {
			return err
		}
	}
	// A link written before someone joined has no row. An unrelated edit
	// must not turn that existing link into a new mention.
	if base > 0 && len(added) != 0 {
		previous, err := tx.KnowledgeVersion.Query().Where(knowledgeversion.DocumentID(documentID), knowledgeversion.Number(base)).
			Select(knowledgeversion.FieldText).String(ctx)
		if err != nil {
			return err
		}
		for _, match := range mentionLink.FindAllStringSubmatch(previous, -1) {
			delete(added, match[1])
		}
	}
	if len(added) == 0 {
		return nil
	}
	teamID, err := tx.KnowledgeDocument.Query().Where(knowledgedocument.ID(documentID)).Select(knowledgedocument.FieldTeamID).String(ctx)
	if err != nil {
		return err
	}
	people, err := tx.Membership.Query().Where(membership.TeamID(teamID)).Select(membership.FieldUserID).Strings(ctx)
	if err != nil {
		return err
	}
	var creates []*ent.KnowledgeMentionCreate
	for _, id := range people {
		if added[id] {
			creates = append(creates, tx.KnowledgeMention.Create().SetDocumentID(documentID).SetUserID(id).SetCreatedAt(at))
		}
	}
	if len(creates) == 0 {
		return nil
	}
	return tx.KnowledgeMention.CreateBulk(creates...).Exec(ctx)
}

// Get is a document the caller reads, with the text of version n, or of its
// current version when n is 0.
func (s *Service) Get(ctx context.Context, c Caller, teamID, documentID string, n int) (Document, error) {
	d, a, err := s.documentAccess(ctx, c, teamID, documentID, true)
	if err != nil {
		return Document{}, err
	}
	if n == 0 {
		n = d.CurrentVersion
	}
	rows, err := s.DB.KnowledgeVersion.Query().Where(knowledgeversion.DocumentID(d.ID)).
		Order(ent.Desc(knowledgeversion.FieldNumber)).
		Select(knowledgeversion.FieldID, knowledgeversion.FieldNumber, knowledgeversion.FieldAuthorID, knowledgeversion.FieldActor, knowledgeversion.FieldClient, knowledgeversion.FieldComputer, knowledgeversion.FieldSessionID, knowledgeversion.FieldNote, knowledgeversion.FieldCreatedAt).
		All(ctx)
	if err != nil {
		return Document{}, err
	}
	authors := map[string]bool{}
	for _, r := range rows {
		authors[r.AuthorID] = true
	}
	people, err := s.people(ctx, authors)
	if err != nil {
		return Document{}, err
	}
	var by Person
	for _, r := range rows {
		if r.Number == d.CurrentVersion {
			by = people[r.AuthorID]
		}
	}
	out := Document{Revision: revision(d), DocumentSummary: summary(d, by), SpaceID: d.SpaceID, Archived: d.DeletedAt != nil, CanEdit: d.DeletedAt == nil && a.editor(c) == nil, CanRestore: d.DeletedAt != nil && a.editor(c) == nil, Version: n, Versions: make([]VersionView, 0, len(rows))}
	for _, r := range rows {
		out.Versions = append(out.Versions, VersionView{Number: r.Number, Author: people[r.AuthorID], Origin: versionOrigin(r), Note: r.Note, CreatedAt: team.Time(r.CreatedAt)})
	}
	v, err := s.DB.KnowledgeVersion.Query().Where(knowledgeversion.DocumentID(d.ID), knowledgeversion.Number(n)).Only(ctx)
	if ent.IsNotFound(err) {
		return Document{}, notFound()
	}
	if err != nil {
		return Document{}, err
	}
	out.Text = v.Text
	if out.Attachments, err = s.attachments(ctx, d.ID); err != nil {
		return Document{}, err
	}
	tree, err := s.Tree(ctx, c, teamID)
	if err != nil {
		return Document{}, err
	}
	if c.notes {
		out.FolderPath = notePath(tree.noteFolders(), d.FolderID)
	}
	if out.Backlinks, err = s.backlinks(ctx, tree, d.ID, d.Title); err != nil {
		return Document{}, err
	}
	return out, nil
}

func (s *Service) people(ctx context.Context, ids map[string]bool) (map[string]Person, error) {
	list := make([]string, 0, len(ids))
	for id := range ids {
		list = append(list, id)
	}
	out := map[string]Person{}
	for _, id := range list {
		out[id] = Person{ID: id}
	}
	users, err := s.DB.User.Query().Where(user.IDIn(list...)).All(ctx)
	if err != nil {
		return nil, err
	}
	for _, u := range users {
		out[u.ID] = Person{ID: u.ID, Name: u.Name, Handle: deref(u.Handle), Image: u.Image}
	}
	return out, nil
}

// AddVersion saves a new text on top of in.BaseVersion; an editor's, or
// their agent's where the space takes its changes. A base that is no longer current is knowledge_stale, and leaves
// the document as it was.
func (s *Service) AddVersion(ctx context.Context, c Caller, teamID, documentID string, in VersionInput) (Document, error) {
	d, a, err := s.document(ctx, c, teamID, documentID)
	if err != nil {
		return Document{}, err
	}
	if err := a.editor(c); err != nil {
		return Document{}, err
	}
	n, err := note(in.Note)
	if err != nil {
		return Document{}, err
	}
	if err := text(in.Text); err != nil {
		return Document{}, err
	}
	if in.BaseVersion != d.CurrentVersion {
		return Document{}, stale()
	}
	if err := s.write(ctx, d.ID, in.BaseVersion, c.UserID, c.Origin, n, in.Text, nil); err != nil {
		return Document{}, err
	}
	return s.Get(ctx, c, teamID, d.ID, 0)
}

// newVersion starts version number of a document by author, with where its
// text came from.
func newVersion(tx *ent.Tx, documentID string, number int, author string, from origin.Origin) *ent.KnowledgeVersionCreate {
	return tx.KnowledgeVersion.Create().SetDocumentID(documentID).SetNumber(number).SetAuthorID(author).
		SetActor(knowledgeversion.Actor(from.Actor)).SetClient(knowledgeversion.Client(from.Client)).
		SetComputer(from.Computer).SetSessionID(from.Session)
}

// write adds version base+1 by a conditional update of the document's
// current version, in one transaction with after (an acceptance's own
// update), so two writes on one base make exactly one version.
func (s *Service) write(ctx context.Context, documentID string, base int, author string, from origin.Origin, n, body string, after func(*ent.Tx) error) error {
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	at := s.now()
	moved, err := tx.KnowledgeDocument.Update().Where(knowledgedocument.ID(documentID), knowledgedocument.CurrentVersion(base), knowledgedocument.DeletedAtIsNil()).
		SetCurrentVersion(base + 1).SetIcon(frontmatter.Icon(body)).SetUpdatedAt(at).Save(ctx)
	if err != nil {
		return err
	}
	if moved == 0 {
		return stale()
	}
	if err := newVersion(tx, documentID, base+1, author, from).SetNote(n).SetText(body).SetCreatedAt(at).Exec(ctx); err != nil {
		if ent.IsConstraintError(err) {
			return stale()
		}
		return err
	}
	if err := syncMentions(ctx, tx, documentID, base, body, at); err != nil {
		return err
	}
	if after != nil {
		if err := after(tx); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// Restore adds a version copying version n; an editor's.
func (s *Service) Restore(ctx context.Context, c Caller, teamID, documentID string, n int) (Document, error) {
	return s.restoreVersion(ctx, c, teamID, documentID, n, nil)
}

func (s *Service) restoreVersion(ctx context.Context, c Caller, teamID, documentID string, n int, base *int) (Document, error) {
	d, a, err := s.document(ctx, c, teamID, documentID)
	if err != nil {
		return Document{}, err
	}
	if err := a.editor(c); err != nil {
		return Document{}, err
	}
	if base != nil && *base != d.CurrentVersion {
		return Document{}, stale()
	}
	v, err := s.DB.KnowledgeVersion.Query().Where(knowledgeversion.DocumentID(d.ID), knowledgeversion.Number(n)).Only(ctx)
	if ent.IsNotFound(err) {
		return Document{}, notFound()
	}
	if err != nil {
		return Document{}, err
	}
	if err := s.write(ctx, d.ID, d.CurrentVersion, c.UserID, c.Origin, "Restored version "+itoa(n), v.Text, nil); err != nil {
		return Document{}, err
	}
	return s.Get(ctx, c, teamID, d.ID, 0)
}

// Patch renames a document or moves it to another folder of its space; an
// editor's.
func (s *Service) Patch(ctx context.Context, c Caller, teamID, documentID string, in DocumentPatch) (Document, error) {
	return s.patch(ctx, c, teamID, documentID, in, "")
}
func (s *Service) patch(ctx context.Context, c Caller, teamID, documentID string, in DocumentPatch, expected string) (Document, error) {
	d, a, err := s.document(ctx, c, teamID, documentID)
	if err != nil {
		return Document{}, err
	}
	if err := a.editor(c); err != nil {
		return Document{}, err
	}
	if expected == "" {
		expected = agentops.ExpectedRevision(ctx)
	}
	if expected != "" && expected != revision(d) {
		return Document{}, stale()
	}
	title, folder := d.Title, d.FolderID
	if in.Title != nil {
		if title, err = name(*in.Title, 120, "title"); err != nil {
			return Document{}, err
		}
	}
	if in.FolderID != nil {
		if err := s.inFolder(ctx, d.SpaceID, *in.FolderID); err != nil {
			return Document{}, err
		}
		folder = *in.FolderID
	}
	entry := activity.Entry{Subject: teamactivity.SubjectDocument, SubjectID: d.ID, SpaceID: d.SpaceID, Title: title}
	err = s.inTx(ctx, func(tx *ent.Tx) error {
		update := tx.KnowledgeDocument.Update().Where(knowledgedocument.ID(d.ID), knowledgedocument.DeletedAtIsNil())
		if expected != "" {
			update.Where(knowledgedocument.Title(d.Title), knowledgedocument.CurrentVersion(d.CurrentVersion), knowledgedocument.FolderID(d.FolderID), knowledgedocument.UpdatedAt(d.UpdatedAt))
		}
		// A rename must not undo a concurrent move, or a move a rename.
		if in.Title != nil {
			update.SetTitle(title)
		}
		if in.FolderID != nil {
			update.SetFolderID(folder)
		}
		n, err := update.Save(ctx)
		if err != nil {
			return err
		}
		if n == 0 && expected != "" {
			return stale()
		}
		if n == 0 {
			return notFound()
		}
		if title != d.Title {
			renamed := entry
			renamed.Action, renamed.Before, renamed.After = teamactivity.ActionRenamed, d.Title, title
			if err := s.record(ctx, tx.Client(), c, teamID, renamed); err != nil {
				return err
			}
		}
		if folder != d.FolderID {
			moved := entry
			moved.Action, moved.Before, moved.After = teamactivity.ActionMoved, folderName(ctx, tx.Client(), d.FolderID), folderName(ctx, tx.Client(), folder)
			return s.record(ctx, tx.Client(), c, teamID, moved)
		}
		return nil
	})
	if ent.IsConstraintError(err) {
		return Document{}, taken()
	} else if err != nil {
		return Document{}, err
	}
	return s.Get(ctx, c, teamID, d.ID, 0)
}

// Archive moves a document to the archive (ADR 0102): it leaves the tree,
// search and proposals, takes no change, and is kept with everything it holds
// until restored or deleted for good, while its readers still open it through
// its links; its title is free meanwhile. An editor's.
func (s *Service) Archive(ctx context.Context, c Caller, teamID, documentID string) error {
	d, a, err := s.document(ctx, c, teamID, documentID)
	if err != nil {
		return err
	}
	if err := a.editor(c); err != nil {
		return err
	}
	return s.inTx(ctx, func(tx *ent.Tx) error {
		n, err := tx.KnowledgeDocument.Update().Where(knowledgedocument.ID(d.ID), knowledgedocument.DeletedAtIsNil()).
			SetDeletedAt(s.now()).SetDeletedBy(c.UserID).SetDeletedID(d.ID).Save(ctx)
		if err != nil {
			return err
		}
		if n == 0 {
			return notFound()
		}
		return s.record(ctx, tx.Client(), c, teamID, activity.Entry{Subject: teamactivity.SubjectDocument, SubjectID: d.ID,
			SpaceID: d.SpaceID, Title: d.Title, Action: teamactivity.ActionDeleted})
	})
}

// deleteAttachments removes the attachment rows of documents, in a caller's
// transaction, and returns the digests they named, whose objects the caller
// forgets once it commits.
func deleteAttachments(ctx context.Context, db *ent.Client, documentIDs []string) ([]string, error) {
	var digests []string
	if err := db.KnowledgeAttachment.Query().Where(knowledgeattachment.DocumentIDIn(documentIDs...)).
		Unique(true).Select(knowledgeattachment.FieldDigest).Scan(ctx, &digests); err != nil {
		return nil, err
	}
	if _, err := db.KnowledgeAttachment.Delete().Where(knowledgeattachment.DocumentIDIn(documentIDs...)).Exec(ctx); err != nil {
		return nil, err
	}
	return digests, nil
}

// deref is a nillable column's value, or empty.
func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// Readable says whether userID may read the document documentID of teamID; a
// loop that links one warns of those who may not (docs/tech/loops.md).
func (s *Service) Readable(ctx context.Context, userID, teamID, documentID string) (bool, error) {
	_, _, err := s.document(ctx, Caller{UserID: userID}, teamID, documentID)
	if e, ok := err.(*wire.Error); ok && e.Status == http.StatusNotFound {
		return false, nil
	}
	return err == nil, err
}
