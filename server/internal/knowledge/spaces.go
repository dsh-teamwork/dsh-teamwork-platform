package knowledge

import (
	"context"
	"net/http"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/activity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgedocument"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgefolder"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeproposal"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespace"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespacemember"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// FolderView is a folder as the tree shows it.
type FolderView struct {
	ID       string `json:"id"`
	ParentID string `json:"parentId"`
	Name     string `json:"name"`
}

// DocumentSummary is a document as the tree shows it.
type DocumentSummary struct {
	UpdatedActor string    `json:"updatedActor,omitempty"`
	FolderPath   *[]string `json:"folderPath,omitempty"`
	ID           string    `json:"id"`
	FolderID     string    `json:"folderId"`
	Title        string    `json:"title"`
	// Icon is its front matter's `icon`, or empty.
	Icon           string `json:"icon"`
	CurrentVersion int    `json:"currentVersion"`
	UpdatedAt      string `json:"updatedAt"`
	// UpdatedBy is who wrote the current version.
	UpdatedBy Person `json:"updatedBy"`
}

// SpaceView is a space the caller reads, with what is in it.
type SpaceView struct {
	Description string `json:"description"`
	CanManage   bool   `json:"canManage"`
	ID          string `json:"id"`
	Name        string `json:"name"`
	Reading     string `json:"reading"`
	CanEdit     bool   `json:"canEdit"`
	// TemplatesFolderID is the folder whose documents a new document may
	// start from, or empty.
	TemplatesFolderID string `json:"templatesFolderId"`
	// OwnerID is the member who answers for the space, told of each change an
	// editor's agent writes straight in.
	OwnerID string `json:"ownerId"`
	// Edits is how an editor's agent's change lands: "direct" or "review".
	Edits     string            `json:"edits"`
	Folders   []FolderView      `json:"folders"`
	Documents []DocumentSummary `json:"documents"`
}

// Tree is a team's knowledge as one member may read it.
type Tree struct {
	CanCreateSpace bool        `json:"canCreateSpace"`
	Spaces         []SpaceView `json:"spaces"`
}

// Tree is every space of teamID the caller reads, with its folders and
// documents, by name.
func (s *Service) Tree(ctx context.Context, c Caller, teamID string) (Tree, error) {
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return Tree{}, err
	}
	q := s.DB.KnowledgeSpace.Query().Where(knowledgespace.TeamID(teamID))
	if c.notes {
		q.Where(knowledgespace.NotesMembershipID(m.ID))
	} else {
		q.Where(knowledgespace.NotesMembershipIDIsNil())
	}
	spaces, err := q.Order(ent.Asc(knowledgespace.FieldName)).All(ctx)
	if err != nil {
		return Tree{}, err
	}
	out := Tree{CanCreateSpace: m.Role == membership.RoleAdmin, Spaces: []SpaceView{}}
	for _, sp := range spaces {
		a, err := s.scopedStanding(ctx, c, m, sp)
		if err != nil {
			return Tree{}, err
		}
		if !a.read {
			continue
		}
		v, err := s.spaceView(ctx, a, c)
		if err != nil {
			return Tree{}, err
		}
		out.Spaces = append(out.Spaces, v)
	}
	return out, nil
}

func (s *Service) spaceView(ctx context.Context, a access, c Caller) (SpaceView, error) {
	v := SpaceView{ID: a.space.ID, Name: a.space.Name, Reading: string(a.space.Reading), CanEdit: a.editor(c) == nil, TemplatesFolderID: a.space.TemplatesFolderID,
		Description: a.space.Description, CanManage: a.manager(c) == nil,
		OwnerID: a.space.OwnerID, Edits: string(a.space.Edits), Folders: []FolderView{}, Documents: []DocumentSummary{}}
	folders, err := s.DB.KnowledgeFolder.Query().Where(knowledgefolder.SpaceID(a.space.ID)).Order(ent.Asc(knowledgefolder.FieldName)).All(ctx)
	if err != nil {
		return v, err
	}
	for _, f := range folders {
		v.Folders = append(v.Folders, FolderView{ID: f.ID, ParentID: f.ParentID, Name: f.Name})
	}
	docs, err := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.SpaceID(a.space.ID), knowledgedocument.DeletedAtIsNil()).Order(ent.Asc(knowledgedocument.FieldTitle)).All(ctx)
	if err != nil {
		return v, err
	}
	v.Documents, err = s.summaries(ctx, a.space.ID, docs, c.notes)
	return v, err
}

func summary(d *ent.KnowledgeDocument, by Person) DocumentSummary {
	return DocumentSummary{ID: d.ID, FolderID: d.FolderID, Title: d.Title, Icon: d.Icon, CurrentVersion: d.CurrentVersion, UpdatedAt: team.Time(d.UpdatedAt), UpdatedBy: by}
}

// summaries is docs, all of spaceID, as the tree shows them: each with the
// author of its current version, read in one query.
func (s *Service) summaries(ctx context.Context, spaceID string, docs []*ent.KnowledgeDocument, notes bool) ([]DocumentSummary, error) {
	out := make([]DocumentSummary, 0, len(docs))
	if len(docs) == 0 {
		return out, nil
	}
	rows, err := s.DB.KnowledgeVersion.Query().Where(currentIn([]any{spaceID}), knowledgeversion.DocumentIDIn(ids(docs)...)).
		Select(knowledgeversion.FieldDocumentID, knowledgeversion.FieldAuthorID, knowledgeversion.FieldActor).All(ctx)
	if err != nil {
		return nil, err
	}
	authorOf := map[string]string{}
	actorOf := map[string]string{}
	wanted := map[string]bool{}
	for _, r := range rows {
		authorOf[r.DocumentID] = r.AuthorID
		if notes {
			actorOf[r.DocumentID] = string(r.Actor)
		}
		wanted[r.AuthorID] = true
	}
	people, err := s.people(ctx, wanted)
	if err != nil {
		return nil, err
	}
	for _, d := range docs {
		row := summary(d, people[authorOf[d.ID]])
		row.UpdatedActor = actorOf[d.ID]
		out = append(out, row)
	}
	return out, nil
}

// CreateSpace makes a space of teamID, read by the whole team. Only the
// team's admin, or their agent, creates one.
func (s *Service) CreateSpace(ctx context.Context, c Caller, teamID, spaceName string) (SpaceView, error) {
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return SpaceView{}, err
	}
	if m.Role != membership.RoleAdmin {
		return SpaceView{}, wire.E(http.StatusForbidden, wire.AdminRequired)
	}
	n, err := name(spaceName, 80, "name")
	if err != nil {
		return SpaceView{}, err
	}
	sp, err := s.DB.KnowledgeSpace.Create().SetTeamID(teamID).SetName(n).SetCreatedBy(c.UserID).SetOwnerID(c.UserID).Save(ctx)
	if ent.IsConstraintError(err) {
		return SpaceView{}, taken()
	}
	if err != nil {
		return SpaceView{}, err
	}
	return s.spaceView(ctx, standingBy(m, sp, nil), c)
}

// SpacePatch updates reader-facing context and the space's settings.
type SpacePatch struct {
	Description       *string `json:"description"`
	Name              *string `json:"name"`
	TemplatesFolderID *string `json:"templatesFolderId"`
	OwnerID           *string `json:"ownerId"`
	Edits             *string `json:"edits"`
}

// The team's existing administrators can recover a space whose owner left.
// Being named an editor grants content access, not control over membership.
func (a access) manager(c Caller) error {
	if err := a.editor(c); err != nil {
		return err
	}
	if c.Origin.IsAgent() || (!a.admin && a.space.OwnerID != c.UserID) {
		return notEditor()
	}
	return nil
}

func (s *Service) managing(ctx context.Context, c Caller, teamID, spaceID string) (access, error) {
	a, err := s.space(ctx, c, teamID, spaceID)
	if err != nil {
		return access{}, err
	}
	return a, a.manager(c)
}

// UpdateSpace maintains settings and reader-facing context, never instructions.
func (s *Service) UpdateSpace(ctx context.Context, c Caller, teamID, spaceID string, in SpacePatch) error {
	a, err := s.managing(ctx, c, teamID, spaceID)
	if err != nil {
		return err
	}
	sp := a.space
	var changes []activity.Entry
	change := func(action teamactivity.Action, before, after string) {
		if before != after {
			changes = append(changes, activity.Entry{Subject: teamactivity.SubjectSpace, SubjectID: sp.ID, SpaceID: sp.ID, Title: sp.Name,
				Action: action, Before: before, After: after})
		}
	}
	var set []func(*ent.KnowledgeSpaceUpdateOne)
	if in.Description != nil {
		description := strings.TrimSpace(*in.Description)
		if strings.ContainsRune(*in.Description, 0) || utf8.RuneCountInString(*in.Description) > 4000 {
			return invalid("At most 4000 characters without NUL", "description")
		}
		set = append(set, func(u *ent.KnowledgeSpaceUpdateOne) { u.SetDescription(description) })
		if description != sp.Description {
			changes = append(changes, activity.Entry{Subject: teamactivity.SubjectSpace, SubjectID: sp.ID, SpaceID: sp.ID, Title: sp.Name, Action: teamactivity.ActionSettings})
		}
	}
	if in.Name != nil {
		n, err := name(*in.Name, 80, "name")
		if err != nil {
			return err
		}
		set = append(set, func(u *ent.KnowledgeSpaceUpdateOne) { u.SetName(n) })
		change(teamactivity.ActionRenamed, sp.Name, n)
	}
	if in.TemplatesFolderID != nil {
		if err := s.inFolder(ctx, spaceID, *in.TemplatesFolderID); err != nil {
			return err
		}
		set = append(set, func(u *ent.KnowledgeSpaceUpdateOne) { u.SetTemplatesFolderID(*in.TemplatesFolderID) })
		change(teamactivity.ActionSettings, "templates: "+folderName(ctx, s.DB, sp.TemplatesFolderID), "templates: "+folderName(ctx, s.DB, *in.TemplatesFolderID))
	}
	if in.OwnerID != nil {
		m, err := s.DB.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(*in.OwnerID)).Only(ctx)
		if ent.IsNotFound(err) {
			return wire.E(http.StatusBadRequest, "knowledge_member_not_in_team")
		}
		if err != nil {
			return err
		}
		owner, err := s.standing(ctx, m, a.space)
		if err != nil {
			return err
		}
		if !owner.edit {
			return wire.E(http.StatusBadRequest, "knowledge_owner_not_editor")
		}
		set = append(set, func(u *ent.KnowledgeSpaceUpdateOne) { u.SetOwnerID(*in.OwnerID) })
		change(teamactivity.ActionSettings, "owner: "+sp.OwnerID, "owner: "+*in.OwnerID)
	}
	if in.Edits != nil {
		if knowledgespace.EditsValidator(knowledgespace.Edits(*in.Edits)) != nil {
			return invalid("direct or review", "edits")
		}
		set = append(set, func(u *ent.KnowledgeSpaceUpdateOne) { u.SetEdits(knowledgespace.Edits(*in.Edits)) })
		change(teamactivity.ActionSettings, "edits: "+string(sp.Edits), "edits: "+*in.Edits)
	}
	err = s.inTx(ctx, func(tx *ent.Tx) error {
		u := tx.KnowledgeSpace.UpdateOneID(spaceID)
		for _, f := range set {
			f(u)
		}
		if err := u.Exec(ctx); err != nil {
			return err
		}
		for _, e := range changes {
			if err := s.record(ctx, tx.Client(), c, teamID, e); err != nil {
				return err
			}
		}
		return nil
	})
	if ent.IsConstraintError(err) {
		return taken()
	}
	return err
}

// DeleteSpace deletes a space with every folder, document, version and
// proposal in it; a space management operation.
func (s *Service) DeleteSpace(ctx context.Context, c Caller, teamID, spaceID string) error {
	a, err := s.managing(ctx, c, teamID, spaceID)
	if err != nil {
		return err
	}
	var digests []string
	if err := s.inTx(ctx, func(tx *ent.Tx) error {
		var err error
		if digests, err = deleteSpace(ctx, tx.Client(), spaceID); err != nil {
			return err
		}
		return s.record(ctx, tx.Client(), c, teamID, activity.Entry{Subject: teamactivity.SubjectSpace, SubjectID: spaceID,
			SpaceID: spaceID, Title: a.space.Name, Action: teamactivity.ActionDeleted})
	}); err != nil {
		return err
	}
	s.Forget(context.WithoutCancel(ctx), teamID, digests)
	return nil
}

// deleteSpace removes a space and everything in it, in a caller's
// transaction, and returns the digests its attachments named.
func deleteSpace(ctx context.Context, db *ent.Client, spaceID string) ([]string, error) {
	docs, err := db.KnowledgeDocument.Query().Where(knowledgedocument.SpaceID(spaceID)).IDs(ctx)
	if err != nil {
		return nil, err
	}
	digests, err := purgeDocuments(ctx, db, docs)
	if err != nil {
		return nil, err
	}
	if _, err := db.KnowledgeFolder.Delete().Where(knowledgefolder.SpaceID(spaceID)).Exec(ctx); err != nil {
		return nil, err
	}
	// New documents proposed to it; a change to a document went with it.
	if _, err := db.KnowledgeProposal.Delete().Where(knowledgeproposal.SpaceID(spaceID)).Exec(ctx); err != nil {
		return nil, err
	}
	if _, err := db.KnowledgeSpaceMember.Delete().Where(knowledgespacemember.SpaceID(spaceID)).Exec(ctx); err != nil {
		return nil, err
	}
	_, err = db.KnowledgeSpace.Delete().Where(knowledgespace.ID(spaceID)).Exec(ctx)
	return digests, err
}

// Access is who reads and who edits a space, besides the team's admins and
// the space's creator, who always edit it.
type Access struct {
	Reading string   `json:"reading"`
	Readers []string `json:"readers"`
	Editors []string `json:"editors"`
}

// Validate holds an access change to its shape.
func (a *Access) Validate() error {
	var is wire.Issues
	if a.Reading != "team" && a.Reading != "members" {
		is.Add("team or members", "reading")
	}
	if a.Readers == nil {
		a.Readers = []string{}
	}
	if a.Editors == nil {
		a.Editors = []string{}
	}
	if len(a.Readers)+len(a.Editors) > 500 {
		is.Add("At most 500 members", "readers")
	}
	return is.Err()
}

// GetAccess is a space's access, for the person managing the space.
func (s *Service) GetAccess(ctx context.Context, c Caller, teamID, spaceID string) (Access, error) {
	a, err := s.managing(ctx, c, teamID, spaceID)
	if err != nil {
		return Access{}, err
	}
	return s.accessList(ctx, a.space)
}

func (s *Service) accessList(ctx context.Context, sp *ent.KnowledgeSpace) (Access, error) {
	rows, err := s.DB.KnowledgeSpaceMember.Query().Where(knowledgespacemember.SpaceID(sp.ID)).All(ctx)
	if err != nil {
		return Access{}, err
	}
	in, err := s.DB.Membership.Query().Where(membership.TeamID(sp.TeamID)).Select(membership.FieldUserID).Strings(ctx)
	if err != nil {
		return Access{}, err
	}
	current := map[string]bool{}
	for _, u := range in {
		current[u] = true
	}
	out := Access{Reading: string(sp.Reading), Readers: []string{}, Editors: []string{}}
	for _, r := range rows {
		if !current[r.UserID] {
			continue // a member who left the team keeps no place in it
		}
		if r.Role == knowledgespacemember.RoleEditor {
			out.Editors = append(out.Editors, r.UserID)
		} else {
			out.Readers = append(out.Readers, r.UserID)
		}
	}
	sort.Strings(out.Readers)
	sort.Strings(out.Editors)
	return out, nil
}

// SetAccess replaces a space's access at once. Every member it
// names must be in the team; readers are kept only while reading is
// "members", and a member named both ways is an editor.
func (s *Service) SetAccess(ctx context.Context, c Caller, teamID, spaceID string, in Access) (Access, error) {
	a, err := s.managing(ctx, c, teamID, spaceID)
	if err != nil {
		return Access{}, err
	}
	before, err := s.accessList(ctx, a.space)
	if err != nil {
		return Access{}, err
	}
	roles := map[string]knowledgespacemember.Role{}
	if in.Reading == "members" {
		for _, u := range in.Readers {
			roles[u] = knowledgespacemember.RoleReader
		}
	}
	for _, u := range in.Editors {
		roles[u] = knowledgespacemember.RoleEditor
	}
	// Transfer ownership before removing the owner's last grant. A former
	// owner who left the team must not block an administrator's recovery.
	if owner := a.space.OwnerID; owner != "" && owner != a.space.CreatedBy && roles[owner] != knowledgespacemember.RoleEditor {
		member, err := s.DB.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(owner)).Only(ctx)
		if err != nil && !ent.IsNotFound(err) {
			return Access{}, err
		}
		if member != nil && !standingBy(member, a.space, nil).edit {
			return Access{}, wire.E(http.StatusBadRequest, "knowledge_owner_not_editor")
		}
	}
	if len(roles) > 0 {
		ids := make([]string, 0, len(roles))
		for u := range roles {
			ids = append(ids, u)
		}
		n, err := s.DB.Membership.Query().Where(membership.TeamID(teamID), membership.UserIDIn(ids...)).Count(ctx)
		if err != nil {
			return Access{}, err
		}
		if n != len(ids) {
			return Access{}, wire.E(http.StatusBadRequest, "knowledge_member_not_in_team")
		}
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return Access{}, err
	}
	defer tx.Rollback()
	if err := tx.KnowledgeSpace.UpdateOneID(spaceID).SetReading(knowledgespace.Reading(in.Reading)).Exec(ctx); err != nil {
		return Access{}, err
	}
	if _, err := tx.KnowledgeSpaceMember.Delete().Where(knowledgespacemember.SpaceID(spaceID)).Exec(ctx); err != nil {
		return Access{}, err
	}
	readers, editors := 0, 0
	for u, role := range roles {
		if err := tx.KnowledgeSpaceMember.Create().SetSpaceID(spaceID).SetUserID(u).SetRole(role).Exec(ctx); err != nil {
			return Access{}, err
		}
		if role == knowledgespacemember.RoleEditor {
			editors++
		} else {
			readers++
		}
	}
	if err := s.record(ctx, tx.Client(), c, teamID, activity.Entry{Subject: teamactivity.SubjectSpace, SubjectID: spaceID, SpaceID: spaceID,
		Title: spaceName(ctx, tx.Client(), spaceID), Action: teamactivity.ActionAccess,
		Before: reach(before.Reading, len(before.Readers), len(before.Editors)), After: reach(in.Reading, readers, editors)}); err != nil {
		return Access{}, err
	}
	if err := tx.Commit(); err != nil {
		return Access{}, err
	}
	return s.GetAccess(ctx, c, teamID, spaceID)
}

// reach is a space's access in short, for a record of its change: whether
// the team or its members read it, and how many members are named.
func reach(reading string, readers, editors int) string {
	return reading + ", " + itoa(readers) + " readers, " + itoa(editors) + " editors"
}

// FolderInput makes or renames a folder.
type FolderInput struct {
	SpaceID  string `json:"spaceId"`
	ParentID string `json:"parentId"`
	Name     string `json:"name"`
}

// CreateFolder makes a folder in a space, at its root or in parentID; an
// editor's.
func (s *Service) CreateFolder(ctx context.Context, c Caller, teamID string, in FolderInput) (FolderView, error) {
	if _, err := s.editing(ctx, c, teamID, in.SpaceID); err != nil {
		return FolderView{}, err
	}
	n, err := name(in.Name, 80, "name")
	if err != nil {
		return FolderView{}, err
	}
	if in.ParentID != "" {
		if ok, err := s.DB.KnowledgeFolder.Query().Where(knowledgefolder.ID(in.ParentID), knowledgefolder.SpaceID(in.SpaceID)).Exist(ctx); err != nil || !ok {
			if err != nil {
				return FolderView{}, err
			}
			return FolderView{}, notFound()
		}
	}
	f, err := s.DB.KnowledgeFolder.Create().SetSpaceID(in.SpaceID).SetParentID(in.ParentID).SetName(n).Save(ctx)
	if ent.IsConstraintError(err) {
		return FolderView{}, taken()
	}
	if err != nil {
		return FolderView{}, err
	}
	return FolderView{ID: f.ID, ParentID: f.ParentID, Name: f.Name}, nil
}

// folder is a folder of teamID and the caller's standing to its space.
func (s *Service) folder(ctx context.Context, c Caller, teamID, folderID string) (*ent.KnowledgeFolder, error) {
	f, err := s.DB.KnowledgeFolder.Get(ctx, folderID)
	if ent.IsNotFound(err) {
		return nil, notFound()
	}
	if err != nil {
		return nil, err
	}
	if _, err := s.editing(ctx, c, teamID, f.SpaceID); err != nil {
		return nil, err
	}
	return f, nil
}

// RenameFolder renames a folder; an editor's.
func (s *Service) RenameFolder(ctx context.Context, c Caller, teamID, folderID, newName string) error {
	f, err := s.folder(ctx, c, teamID, folderID)
	if err != nil {
		return err
	}
	n, err := name(newName, 80, "name")
	if err != nil {
		return err
	}
	err = s.inTx(ctx, func(tx *ent.Tx) error {
		if err := tx.KnowledgeFolder.UpdateOneID(folderID).SetName(n).Exec(ctx); err != nil {
			return err
		}
		return s.record(ctx, tx.Client(), c, teamID, activity.Entry{Subject: teamactivity.SubjectFolder, SubjectID: f.ID, SpaceID: f.SpaceID,
			Title: n, Action: teamactivity.ActionRenamed, Before: f.Name, After: n})
	})
	if ent.IsConstraintError(err) {
		return taken()
	}
	return err
}

// DeleteFolder deletes an empty folder; an editor's. One that still holds a
// folder or a document is knowledge_folder_not_empty.
func (s *Service) DeleteFolder(ctx context.Context, c Caller, teamID, folderID string) error {
	f, err := s.folder(ctx, c, teamID, folderID)
	if err != nil {
		return err
	}
	inside, err := s.DB.KnowledgeFolder.Query().Where(knowledgefolder.ParentID(folderID)).Exist(ctx)
	if err == nil && !inside {
		inside, err = s.DB.KnowledgeDocument.Query().Where(knowledgedocument.FolderID(folderID), knowledgedocument.DeletedAtIsNil()).Exist(ctx)
	}
	if err != nil {
		return err
	}
	if inside {
		return wire.E(http.StatusConflict, "knowledge_folder_not_empty")
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// A space whose templates were in it has none.
	if err := tx.KnowledgeSpace.Update().Where(knowledgespace.TemplatesFolderID(folderID)).SetTemplatesFolderID("").Exec(ctx); err != nil {
		return err
	}
	if err := tx.KnowledgeFolder.DeleteOneID(folderID).Exec(ctx); err != nil {
		return err
	}
	if err := s.record(ctx, tx.Client(), c, teamID, activity.Entry{Subject: teamactivity.SubjectFolder, SubjectID: f.ID, SpaceID: f.SpaceID,
		Title: f.Name, Action: teamactivity.ActionDeleted}); err != nil {
		return err
	}
	return tx.Commit()
}
