package knowledge

import (
	"context"
	"crypto/rand"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespace"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/origin"
)

// Ordinary calls cannot enter a private space, including by a known document ID.
// The converse keeps agents from using notes to edit shared documents.
func (s *Service) scopedStanding(ctx context.Context, c Caller, m *ent.Membership, sp *ent.KnowledgeSpace) (access, error) {
	if !c.notes {
		return s.standing(ctx, m, sp)
	}
	own := sp.NotesMembershipID != nil && *sp.NotesMembershipID == m.ID
	return access{space: sp, m: m, read: own, edit: own}, nil
}

type NotesInput struct {
	Destination *string `json:"destination"`
	FolderID    *string `json:"folderId"`
	Revision    string  `json:"revision"`
	Enabled     *bool   `json:"enabled"`
	Action      string  `json:"action"`
	DocumentID  string  `json:"documentId"`
	Query       string  `json:"query"`
	Version     int     `json:"version"`
	BaseVersion int     `json:"baseVersion"`
	Title       string  `json:"title"`
	Text        string  `json:"text"`
	Note        string  `json:"note"`
}

// Only creation materializes a notebook. A concurrent first writer can win the unique index.
func (s *Service) notebook(ctx context.Context, m *ent.Membership) (string, error) {
	find := func() (string, error) {
		return s.DB.KnowledgeSpace.Query().Where(knowledgespace.TeamID(m.TeamID), knowledgespace.NotesMembershipID(m.ID)).OnlyID(ctx)
	}
	id, err := find()
	if !ent.IsNotFound(err) {
		return id, err
	}
	sp, err := s.DB.KnowledgeSpace.Create().SetTeamID(m.TeamID).SetCreatedBy(m.UserID).SetOwnerID(m.UserID).
		SetNotesMembershipID(m.ID).SetReading(knowledgespace.ReadingMembers).SetName("notes-" + rand.Text()).Save(ctx)
	if ent.IsConstraintError(err) {
		return find()
	}
	if err != nil {
		return "", err
	}
	return sp.ID, nil
}

// WorkNotes uses the Knowledge version checks and provenance. No caller supplies
// a member or space, and no space administration is exposed here.
func (s *Service) WorkNotes(ctx context.Context, c Caller, teamID string, in NotesInput) (any, error) {
	if c.ExternalAgent {
		return nil, notFound()
	}
	c.notes = true
	// A computer bearer cannot switch to person operations using a panel header.
	if c.TeamID != "" {
		if !c.Origin.IsAgent() || c.Origin.Session == "" || c.ComputerMembership == "" {
			return nil, notFound()
		}
		switch in.Action {
		case "tree", "new_folder", "move", "search", "read", "create", "update":
		default:
			return nil, notFound()
		}
	}
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return nil, err
	}
	// Administrative controls require a first-party person credential, never a plugin actor header.
	switch in.Action {
	case "move":
		if !c.Console && c.Origin.Client != origin.App && (!c.Origin.IsAgent() || c.Origin.Session == "" || in.Revision == "") {
			return nil, notFound()
		}
	case "cloud_status", "cloud_set", "rename_folder", "delete_folder", "rename", "restore":
		if !c.Console && c.Origin.Client != origin.App {
			return nil, notFound()
		}
	}
	switch in.Action {
	case "tree":
		tree, err := s.Tree(ctx, c, teamID)
		tree.CanCreateSpace = false
		return tree, err
	case "new_folder":
		id, err := s.notebook(ctx, m)
		if err != nil {
			return nil, err
		}
		return s.CreateFolder(ctx, c, teamID, FolderInput{SpaceID: id, ParentID: deref(in.FolderID), Name: in.Title})
	case "rename_folder":
		return struct{}{}, s.RenameFolder(ctx, c, teamID, deref(in.FolderID), in.Title)
	case "delete_folder":
		return struct{}{}, s.DeleteFolder(ctx, c, teamID, deref(in.FolderID))
	case "move":
		if in.FolderID == nil {
			return nil, invalid("Choose a destination", "folderId")
		}
		return s.patch(ctx, c, teamID, in.DocumentID, DocumentPatch{FolderID: in.FolderID}, in.Revision)
	case "rename":
		return s.Patch(ctx, c, teamID, in.DocumentID, DocumentPatch{Title: &in.Title})
	case "restore":
		return s.restoreVersion(ctx, c, teamID, in.DocumentID, in.Version, &in.BaseVersion)
	case "cloud_status", "cloud_set":
		enabled := m.CloudNotes
		if in.Action == "cloud_set" {
			if in.Enabled == nil {
				return nil, invalid("Choose whether to allow cloud notes", "enabled")
			}
			enabled = *in.Enabled
			if err := s.DB.Membership.UpdateOne(m).SetCloudNotes(enabled).Exec(ctx); err != nil {
				return nil, err
			}
		}
		return map[string]bool{"enabled": enabled}, nil
	case "list":
		tree, err := s.Tree(ctx, c, teamID)
		if err != nil {
			return nil, err
		}
		if len(tree.Spaces) == 0 {
			return []DocumentSummary{}, nil
		}
		docs := tree.Spaces[0].Documents
		byID := tree.noteFolders()
		for i := range docs {
			docs[i].FolderPath = notePath(byID, docs[i].FolderID)
		}
		return docs, nil
	case "search":
		page, err := s.Search(ctx, c, teamID, in.Query, "")
		return page.Results, err
	case "read":
		doc, err := s.Get(ctx, c, teamID, in.DocumentID, in.Version)
		if err == nil && doc.Archived {
			return nil, notFound()
		}
		return doc, err
	case "create":
		id, err := s.notebook(ctx, m)
		if err != nil {
			return nil, err
		}
		return s.CreateDocument(ctx, c, teamID, DocumentInput{SpaceID: id, FolderID: deref(in.FolderID), Title: in.Title, Text: in.Text, Note: in.Note})
	case "update":
		return s.AddVersion(ctx, c, teamID, in.DocumentID, VersionInput{BaseVersion: in.BaseVersion, Text: in.Text, Note: in.Note})
	case "archived":
		if c.Origin.IsAgent() {
			return nil, notEditor()
		}
		return s.Deleted(ctx, c, teamID)
	case "unarchive":
		if c.Origin.IsAgent() {
			return nil, notEditor()
		}
		return s.Undelete(ctx, c, teamID, in.DocumentID, in.Destination)
	case "archive":
		if c.Origin.IsAgent() {
			return nil, notEditor()
		}
		return struct{}{}, s.Archive(ctx, c, teamID, in.DocumentID)
	default:
		return nil, invalid("Unknown notes action", "action")
	}
}

// The caller's private tree has at most one space. Never resolve a supplied
// folder ID against the team tree or a different member's notebook.
func (t Tree) noteFolders() map[string]FolderView {
	byID := map[string]FolderView{}
	for _, sp := range t.Spaces {
		for _, f := range sp.Folders {
			byID[f.ID] = f
		}
	}
	return byID
}

func notePath(byID map[string]FolderView, id string) *[]string {
	path := folders(byID, id)
	return &path
}
