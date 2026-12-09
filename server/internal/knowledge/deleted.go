package knowledge

import (
	"context"
	"fmt"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
	"strconv"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/activity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgedocument"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgefolder"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeproposal"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespace"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamactivity"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
)

// ArchiveListSize is the most archived documents a list returns, the newest first.
const ArchiveListSize = 200

// revision names the state an editor saw before confirming a permanent
// deletion; any change since makes the deletion resource_changed.
func revision(d *ent.KnowledgeDocument) string {
	return wire.Revision(d.ID, d.Title, d.FolderID, strconv.Itoa(d.CurrentVersion), d.UpdatedAt.UTC().String(), fmt.Sprint(d.DeletedAt))
}

// Deleted is an archived document, as its space's editors see it.
type Deleted struct {
	Revision  string `json:"revision"`
	ID        string `json:"id"`
	Title     string `json:"title"`
	SpaceID   string `json:"spaceId"`
	FolderID  string `json:"folderId"`
	DeletedBy Person `json:"deletedBy"`
	DeletedAt string `json:"deletedAt"`
}

// DeletedList is a team's archived documents.
type DeletedList struct {
	Documents []Deleted `json:"documents"`
}

// record writes a change that leaves no row of its own (ADR 0090), in db,
// the change's transaction.
func (s *Service) record(ctx context.Context, db *ent.Client, c Caller, teamID string, e activity.Entry) error {
	return activity.Record(ctx, db, teamID, c.UserID, c.Origin, s.now(), e)
}

// Deleted is the archived documents of the spaces of teamID the caller
// edits, the newest first.
func (s *Service) Deleted(ctx context.Context, c Caller, teamID string) (DeletedList, error) {
	tree, err := s.Tree(ctx, c, teamID)
	if err != nil {
		return DeletedList{}, err
	}
	var spaces []string
	for _, sp := range tree.Spaces {
		if sp.CanEdit {
			spaces = append(spaces, sp.ID)
		}
	}
	out := DeletedList{Documents: []Deleted{}}
	if len(spaces) == 0 {
		return out, nil
	}
	rows, err := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.SpaceIDIn(spaces...), knowledgedocument.DeletedAtNotNil()).Order(ent.Desc(knowledgedocument.FieldDeletedAt)).Limit(ArchiveListSize).All(ctx)
	if err != nil {
		return DeletedList{}, err
	}
	who := map[string]bool{}
	for _, d := range rows {
		who[d.DeletedBy] = true
	}
	people, err := s.people(ctx, who)
	if err != nil {
		return DeletedList{}, err
	}
	for _, d := range rows {
		out.Documents = append(out.Documents, Deleted{Revision: revision(d), ID: d.ID, Title: d.Title, SpaceID: d.SpaceID, FolderID: d.FolderID,
			DeletedBy: people[d.DeletedBy], DeletedAt: team.Time(*d.DeletedAt)})
	}
	return out, nil
}

// deleted is an archived document of teamID in a space the caller edits.
func (s *Service) deleted(ctx context.Context, c Caller, teamID, documentID string) (*ent.KnowledgeDocument, error) {
	d, err := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.ID(documentID), knowledgedocument.TeamID(teamID),
		knowledgedocument.DeletedAtNotNil()).Only(ctx)
	if ent.IsNotFound(err) {
		if _, err := s.member(ctx, c, teamID); err != nil {
			return nil, err
		}
		return nil, notFound()
	}
	if err != nil {
		return nil, err
	}
	if _, err := s.editing(ctx, c, teamID, d.SpaceID); err != nil {
		return nil, err
	}
	return d, nil
}

// Undelete puts an archived document back where it was, or in destination
// (a folder of its space, or "" for its root); when its folder is gone the
// editor must choose one. A live document of its title there since is
// knowledge_name_taken.
func (s *Service) Undelete(ctx context.Context, c Caller, teamID, documentID string, destination *string) (Document, error) {
	d, err := s.deleted(ctx, c, teamID, documentID)
	if err != nil {
		return Document{}, err
	}
	folder := d.FolderID
	if destination != nil {
		folder = *destination
	}
	if folder != "" {
		ok, err := s.DB.KnowledgeFolder.Query().Where(knowledgefolder.ID(folder), knowledgefolder.SpaceID(d.SpaceID)).Exist(ctx)
		if err != nil {
			return Document{}, err
		}
		if !ok {
			return Document{}, invalid("Choose a folder in the original space", "folderId")
		}
	}
	err = s.inTx(ctx, func(tx *ent.Tx) error {
		n, err := tx.KnowledgeDocument.Update().Where(knowledgedocument.ID(d.ID), knowledgedocument.DeletedAtNotNil()).
			ClearDeletedAt().SetDeletedBy("").SetDeletedID("").SetFolderID(folder).Save(ctx)
		if err != nil {
			return err
		}
		if n == 0 {
			return notFound()
		}
		return s.record(ctx, tx.Client(), c, teamID, activity.Entry{Subject: teamactivity.SubjectDocument, SubjectID: d.ID,
			SpaceID: d.SpaceID, Title: d.Title, Action: teamactivity.ActionRestored})
	})
	if ent.IsConstraintError(err) {
		return Document{}, taken()
	}
	if err != nil {
		return Document{}, err
	}
	return s.Get(ctx, c, teamID, d.ID, 0)
}

// Purge deletes an archived document for good, with everything it holds; an
// editor's.
func (s *Service) Purge(ctx context.Context, c Caller, teamID, documentID string, expected string) error {
	d, err := s.deleted(ctx, c, teamID, documentID)
	if err != nil {
		return err
	}
	return s.purgeOne(ctx, c, teamID, d, expected)
}

// DeletePermanent deletes a live document for good without archiving it
// first, with everything it holds; an editor's.
func (s *Service) DeletePermanent(ctx context.Context, c Caller, teamID, id string, expected string) error {
	d, access, err := s.document(ctx, c, teamID, id)
	if err != nil {
		return err
	}
	if err := access.editor(c); err != nil {
		return err
	}
	return s.purgeOne(ctx, c, teamID, d, expected)
}

// purgeOne deletes d with everything it holds in one transaction that also
// queues its unnamed attachments for release (objectstore.QueueCleanup).
func (s *Service) purgeOne(ctx context.Context, c Caller, teamID string, d *ent.KnowledgeDocument, expected string) error {
	// Deleting for good names the state the person confirmed: none is refused, an older one is stale.
	if expected == "" {
		return invalid("Name the revision you confirmed", "revision")
	}
	if expected != revision(d) {
		return wire.E(409, "resource_changed")
	}
	var job *ent.ObjectCleanup
	err := s.inTx(ctx, func(tx *ent.Tx) error {
		guard := tx.KnowledgeDocument.Update().Where(knowledgedocument.ID(d.ID), knowledgedocument.UpdatedAtEQ(d.UpdatedAt)).SetUpdatedAt(s.now())
		if d.DeletedAt == nil {
			guard.Where(knowledgedocument.DeletedAtIsNil())
		} else {
			guard.Where(knowledgedocument.DeletedAtEQ(*d.DeletedAt))
		}
		n, err := guard.Save(ctx)
		if err != nil {
			return err
		}
		if n != 1 {
			return notFound()
		}

		digests, err := purgeDocuments(ctx, tx.Client(), []string{d.ID})
		if err != nil {
			return err
		}
		job, err = objectstore.QueueCleanup(ctx, tx, teamID, ObjectKind, digests)
		if err != nil {
			return err
		}
		return s.record(ctx, tx.Client(), c, teamID, activity.Entry{Subject: teamactivity.SubjectDocument, SubjectID: d.ID,
			SpaceID: d.SpaceID, Title: d.Title, Action: teamactivity.ActionPurged})
	})
	if err != nil {
		return err
	}
	objectstore.TryRelease(ctx, s.DB, s.Store, job)
	return nil
}

// purgeDocuments removes documents with their versions, proposals, comments
// and attachments, in a caller's transaction, and returns the digests the
// attachments named, whose objects the caller forgets once it commits.
func purgeDocuments(ctx context.Context, db *ent.Client, documentIDs []string) ([]string, error) {
	if len(documentIDs) == 0 {
		return nil, nil
	}
	digests, err := deleteAttachments(ctx, db, documentIDs)
	if err != nil {
		return nil, err
	}
	if _, err := db.KnowledgeVersion.Delete().Where(knowledgeversion.DocumentIDIn(documentIDs...)).Exec(ctx); err != nil {
		return nil, err
	}
	if _, err := db.KnowledgeProposal.Delete().Where(knowledgeproposal.DocumentIDIn(documentIDs...)).Exec(ctx); err != nil {
		return nil, err
	}
	if err := deleteComments(ctx, db, documentIDs); err != nil {
		return nil, err
	}
	_, err = db.KnowledgeDocument.Delete().Where(knowledgedocument.IDIn(documentIDs...)).Exec(ctx)
	return digests, err
}

// Activity is a team's changes that leave no row of their own, in the spaces
// the caller reads, the newest first.
type Activity struct {
	Entries []ActivityEntry `json:"entries"`
}

// ActivityEntry is one change, with the person whose change, or whose
// agent's, it was.
type ActivityEntry struct {
	activity.View
	By Person `json:"by"`
}

// Activity is teamID's knowledge activity in the spaces the caller reads, or
// in spaceID alone when it is set.
func (s *Service) Activity(ctx context.Context, c Caller, teamID, spaceID string) (Activity, error) {
	tree, err := s.Tree(ctx, c, teamID)
	if err != nil {
		return Activity{}, err
	}
	var spaces []string
	for _, sp := range tree.Spaces {
		if spaceID == "" || sp.ID == spaceID {
			spaces = append(spaces, sp.ID)
		}
	}
	out := Activity{Entries: []ActivityEntry{}}
	if len(spaces) == 0 {
		if spaceID != "" {
			return Activity{}, notFound()
		}
		return out, nil
	}
	rows, err := activity.List(ctx, s.DB, teamID, s.now(), teamactivity.SpaceIDIn(spaces...))
	if err != nil {
		return Activity{}, err
	}
	who := map[string]bool{}
	for _, r := range rows {
		who[r.By] = true
	}
	people, err := s.people(ctx, who)
	if err != nil {
		return Activity{}, err
	}
	for _, r := range rows {
		out.Entries = append(out.Entries, ActivityEntry{View: r, By: people[r.By]})
	}
	return out, nil
}

// inTx runs fn in a transaction, committed when it returns nil.
func (s *Service) inTx(ctx context.Context, fn func(*ent.Tx) error) error {
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

// spaceName is a space's name, for a record of a change to it.
func spaceName(ctx context.Context, db *ent.Client, spaceID string) string {
	sp, err := db.KnowledgeSpace.Query().Where(knowledgespace.ID(spaceID)).Only(ctx)
	if err != nil {
		return ""
	}
	return sp.Name
}

// folderName is a folder's name for a record, "" for a space's root.
func folderName(ctx context.Context, db *ent.Client, folderID string) string {
	if folderID == "" {
		return ""
	}
	f, err := db.KnowledgeFolder.Get(ctx, folderID)
	if err != nil {
		return ""
	}
	return f.Name
}
