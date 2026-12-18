package knowledge

import (
	"context"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgedocument"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgemention"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeproposal"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgespace"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeversion"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/knowledge/frontmatter"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/team"
)

// Found is a document a search, or a mention, finds: where it is, and the
// line it was found on with the heading above that line.
type Found struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	SpaceID     string `json:"spaceId"`
	Version     int    `json:"version"`
	TitleMatch  bool   `json:"titleMatch"`
	Heading     string `json:"heading"`
	Snippet     string `json:"snippet"`
	UpdatedAt   string `json:"updatedAt"`
	MentionedAt string `json:"mentionedAt,omitempty"`
}

// maxFound is the most documents one search answers with.
const maxFound = 30

// Search finds the documents the caller reads whose title or current text
// holds q, ignoring case, for a person in the console
// (docs/tech/knowledge.md, "Search"). A title match ranks first, then the
// documents that hold q most often. It reads every matching text as it is,
// with no index, which serves a team up to a few thousand documents; agents
// search their synced copy instead.
func (s *Service) Search(ctx context.Context, c Caller, teamID, q string) ([]Found, error) {
	q = strings.TrimSpace(q)
	if q == "" || utf8.RuneCountInString(q) > 100 {
		return nil, invalid("A query of 1 to 100 characters", "q")
	}
	tree, err := s.Tree(ctx, c, teamID)
	if err != nil {
		return nil, err
	}
	ids, docs := treeDocuments(tree)
	out := []Found{}
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := s.DB.KnowledgeVersion.Query().Where(currentIn(ids), knowledgeversion.TextContainsFold(q)).
		Select(knowledgeversion.FieldDocumentID, knowledgeversion.FieldText).All(ctx)
	if err != nil {
		return nil, err
	}
	texts := map[string]string{}
	for _, r := range rows {
		texts[r.DocumentID] = r.Text
	}
	needle := fold(q)
	counts := map[string]int{}
	for id, d := range docs {
		f := Found{ID: id, Title: d.summary.Title, SpaceID: d.space, Version: d.summary.CurrentVersion, UpdatedAt: d.summary.UpdatedAt}
		f.TitleMatch = strings.Contains(fold(d.summary.Title), needle)
		if text, ok := texts[id]; ok {
			counts[id], f.Heading, f.Snippet = locate(text, needle)
		}
		if f.TitleMatch || counts[id] > 0 {
			out = append(out, f)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if a.TitleMatch != b.TitleMatch {
			return a.TitleMatch
		}
		if counts[a.ID] != counts[b.ID] {
			return counts[a.ID] > counts[b.ID]
		}
		return a.Title < b.Title
	})
	if len(out) > maxFound {
		out = out[:maxFound]
	}
	return out, nil
}

// Mentions is every document the caller reads whose current text mentions
// them, `@[Name](their-id)`, the owner property included; newest mention
// first, with the line that mentions them.
func (s *Service) Mentions(ctx context.Context, c Caller, teamID string) ([]Found, error) {
	tree, err := s.Tree(ctx, c, teamID)
	if err != nil {
		return nil, err
	}
	ids, docs := treeDocuments(tree)
	out := []Found{}
	if len(ids) == 0 {
		return out, nil
	}
	mentions, err := s.DB.KnowledgeMention.Query().Where(knowledgemention.UserID(c.UserID),
		knowledgemention.HasDocumentWith(knowledgedocument.TeamID(teamID), knowledgedocument.DeletedAtIsNil())).All(ctx)
	if err != nil {
		return nil, err
	}
	times := map[string]string{}
	var mentioned []string
	for _, m := range mentions {
		if _, ok := docs[m.DocumentID]; ok {
			mentioned = append(mentioned, m.DocumentID)
			times[m.DocumentID] = team.Time(m.CreatedAt)
		}
	}
	if len(mentioned) == 0 {
		return out, nil
	}
	rows, err := s.DB.KnowledgeVersion.Query().Where(currentIn(ids), knowledgeversion.DocumentIDIn(mentioned...)).
		Select(knowledgeversion.FieldDocumentID, knowledgeversion.FieldText).All(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		d, ok := docs[r.DocumentID]
		if !ok {
			continue
		}
		for _, at := range mentionLink.FindAllStringSubmatchIndex(r.Text, -1) {
			if r.Text[at[2]:at[3]] != c.UserID {
				continue
			}
			heading, line := around(r.Text, at[0])
			out = append(out, Found{ID: r.DocumentID, Title: d.summary.Title, SpaceID: d.space, Version: d.summary.CurrentVersion, Heading: heading, Snippet: line, UpdatedAt: d.summary.UpdatedAt, MentionedAt: times[r.DocumentID]})
			break
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].MentionedAt > out[j].MentionedAt })
	return out, nil
}

// Change is one version of a document the caller reads, as the knowledge
// home lists what moved lately.
type Change struct {
	DocumentID string `json:"documentId"`
	Title      string `json:"title"`
	SpaceID    string `json:"spaceId"`
	VersionView
}

// maxChanges is the most versions one list of changes holds.
const maxChanges = 30

// Changes is the newest versions saved to documents the caller reads, newest
// first, at most maxChanges: who saved each, from where and with which note,
// so a reader sees what moved since they last looked without opening each
// document's history.
func (s *Service) Changes(ctx context.Context, c Caller, teamID string) ([]Change, error) {
	tree, err := s.Tree(ctx, c, teamID)
	if err != nil {
		return nil, err
	}
	spaces, docs := treeDocuments(tree)
	out := []Change{}
	if len(spaces) == 0 {
		return out, nil
	}
	rows, err := s.DB.KnowledgeVersion.Query().Where(inSpaces(spaces)).
		Order(ent.Desc(knowledgeversion.FieldCreatedAt), ent.Desc(knowledgeversion.FieldNumber)).Limit(maxChanges).
		Select(knowledgeversion.FieldDocumentID, knowledgeversion.FieldNumber, knowledgeversion.FieldAuthorID, knowledgeversion.FieldActor, knowledgeversion.FieldClient,
			knowledgeversion.FieldComputer, knowledgeversion.FieldSessionID, knowledgeversion.FieldNote, knowledgeversion.FieldCreatedAt).All(ctx)
	if err != nil {
		return nil, err
	}
	authors := map[string]bool{}
	for _, r := range rows {
		authors[r.AuthorID] = true
	}
	people, err := s.people(ctx, authors)
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		d, ok := docs[r.DocumentID]
		if !ok {
			continue
		}
		out = append(out, Change{DocumentID: r.DocumentID, Title: d.summary.Title, SpaceID: d.space, VersionView: VersionView{
			Number: r.Number, Author: people[r.AuthorID], Origin: versionOrigin(r), Note: r.Note, CreatedAt: team.Time(r.CreatedAt),
		}})
	}
	return out, nil
}

// Attention is what waits on the caller in teamID's knowledge
// (docs/tech/architecture.md, "Attention"): the pending proposals they may
// decide that someone else made, and what is new to them since seen, the
// documents that mention them and the versions another member's agent saved
// straight into a space they own (ADR 0090).
type Attention struct {
	ToDecide int
	Mentions team.Fresh
	Edits    team.Fresh
}

func (s *Service) Attention(ctx context.Context, c Caller, teamID string, mentionsSeen, editsSeen time.Time) (Attention, error) {
	// Every client asks this every few seconds, so it reads only what it counts: the team's spaces and the caller's
	// standing in each, then the few proposals, mentions and versions that can count, never the whole tree.
	var out Attention
	m, err := s.member(ctx, c, teamID)
	if err != nil {
		return out, err
	}
	spaces, err := s.DB.KnowledgeSpace.Query().Where(knowledgespace.TeamID(teamID)).All(ctx)
	if err != nil || len(spaces) == 0 {
		return out, err
	}
	stand, err := s.standings(ctx, m, spaces)
	if err != nil {
		return out, err
	}
	var read []string
	var told []any
	for _, sp := range spaces {
		if !stand[sp.ID].read {
			continue
		}
		read = append(read, sp.ID)
		if sp.OwnerID == c.UserID && sp.Edits == knowledgespace.EditsDirect {
			told = append(told, sp.ID)
		}
	}

	// Proposals someone else made that the caller may decide, as Proposals marks them, on documents not archived.
	pending, err := s.DB.KnowledgeProposal.Query().Where(knowledgeproposal.TeamID(teamID), knowledgeproposal.StateEQ(knowledgeproposal.StatePending),
		knowledgeproposal.AuthorIDNEQ(c.UserID)).Select(knowledgeproposal.FieldSpaceID, knowledgeproposal.FieldDocumentID).All(ctx)
	if err != nil {
		return out, err
	}
	var onDocs []string
	for _, p := range pending {
		if p.DocumentID != "" {
			onDocs = append(onDocs, p.DocumentID)
		}
	}
	docs, err := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.IDIn(onDocs...)).
		Select(knowledgedocument.FieldSpaceID, knowledgedocument.FieldDeletedAt).All(ctx)
	if err != nil {
		return out, err
	}
	live := map[string]string{}
	for _, d := range docs {
		if d.DeletedAt == nil {
			live[d.ID] = d.SpaceID
		}
	}
	for _, p := range pending {
		spaceID := p.SpaceID
		if p.DocumentID != "" {
			var ok bool
			if spaceID, ok = live[p.DocumentID]; !ok {
				continue
			}
		}
		if a, ok := stand[spaceID]; ok && a.editor(c) == nil {
			out.ToDecide++
		}
	}
	if len(read) == 0 {
		return out, nil
	}

	rows, err := s.DB.KnowledgeMention.Query().Where(knowledgemention.UserID(c.UserID),
		knowledgemention.HasDocumentWith(knowledgedocument.SpaceIDIn(read...), knowledgedocument.DeletedAtIsNil()),
		knowledgemention.CreatedAtGTE(mentionsSeen.Truncate(time.Millisecond).Add(time.Millisecond))).
		Select(knowledgemention.FieldCreatedAt).All(ctx)
	if err != nil {
		return out, err
	}
	for _, r := range rows {
		out.Mentions.Add(team.Time(r.CreatedAt), mentionsSeen)
	}

	// Versions another member's agent saved straight into a space the caller owns, after its first (ADR 0090).
	if len(told) > 0 {
		versions, err := s.DB.KnowledgeVersion.Query().Where(inSpaces(told), knowledgeversion.ActorEQ(knowledgeversion.ActorAgent),
			knowledgeversion.AuthorIDNEQ(c.UserID), knowledgeversion.NumberGT(1),
			knowledgeversion.CreatedAtGTE(editsSeen.Truncate(time.Millisecond).Add(time.Millisecond))).
			Select(knowledgeversion.FieldCreatedAt).All(ctx)
		if err != nil {
			return out, err
		}
		for _, v := range versions {
			out.Edits.Add(team.Time(v.CreatedAt), editsSeen)
		}
	}
	return out, nil
}

// Row is a document as a folder's table shows it: its place in the tree and
// its front matter as written, which the console reads its properties from.
type Row struct {
	DocumentSummary
	FrontMatter string `json:"frontMatter"`
}

// Rows is the documents directly in a folder of a space the caller reads,
// or at its root when folderID is empty, with their front matter.
func (s *Service) Rows(ctx context.Context, c Caller, teamID, spaceID, folderID string) ([]Row, error) {
	if _, err := s.space(ctx, c, teamID, spaceID); err != nil {
		return nil, err
	}
	if err := s.inFolder(ctx, spaceID, folderID); err != nil {
		return nil, err
	}
	docs, err := s.DB.KnowledgeDocument.Query().Where(knowledgedocument.SpaceID(spaceID), knowledgedocument.FolderID(folderID), knowledgedocument.DeletedAtIsNil()).
		Order(ent.Asc(knowledgedocument.FieldTitle)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]Row, 0, len(docs))
	if len(docs) == 0 {
		return out, nil
	}
	rows, err := s.DB.KnowledgeVersion.Query().Where(currentIn([]any{spaceID}), knowledgeversion.DocumentIDIn(ids(docs)...)).
		Select(knowledgeversion.FieldDocumentID, knowledgeversion.FieldText).All(ctx)
	if err != nil {
		return nil, err
	}
	texts := map[string]string{}
	for _, r := range rows {
		texts[r.DocumentID] = r.Text
	}
	summaries, err := s.summaries(ctx, spaceID, docs)
	if err != nil {
		return nil, err
	}
	for i, d := range docs {
		out = append(out, Row{DocumentSummary: summaries[i], FrontMatter: frontmatter.Pattern.FindString(texts[d.ID])})
	}
	return out, nil
}

func ids(docs []*ent.KnowledgeDocument) []string {
	out := make([]string, 0, len(docs))
	for _, d := range docs {
		out = append(out, d.ID)
	}
	return out
}

type placed struct {
	summary DocumentSummary
	space   string
}

// treeDocuments is the spaces of a tree, as a query's arguments, and its
// documents by id.
func treeDocuments(tree Tree) ([]any, map[string]placed) {
	var spaces []any
	docs := map[string]placed{}
	for _, sp := range tree.Spaces {
		spaces = append(spaces, sp.ID)
		for _, d := range sp.Documents {
			docs[d.ID] = placed{summary: d, space: sp.ID}
		}
	}
	return spaces, docs
}

// fold is s in lower case, rune by rune, so an index into it is an index
// into s's runes.
func fold(s string) string {
	return strings.Map(unicode.ToLower, s)
}

// locate counts needle in text, ignoring case, and gives the heading above
// its first appearance and the line it is on.
func locate(text, needle string) (int, string, string) {
	lower := []rune(fold(text))
	n := []rune(needle)
	count, first := 0, -1
	for i := 0; i+len(n) <= len(lower); i++ {
		if string(lower[i:i+len(n)]) == needle {
			if first < 0 {
				first = i
			}
			count++
			i += len(n) - 1
		}
	}
	if first < 0 {
		return 0, "", ""
	}
	heading, line := around(text, len(string([]rune(text)[:first])))
	return count, heading, line
}

// around is the heading above byte offset at in text, without its marks,
// and the line at holds, trimmed to at most 160 characters around at.
func around(text string, at int) (string, string) {
	start := strings.LastIndexByte(text[:at], '\n') + 1
	end := strings.IndexByte(text[at:], '\n')
	if end < 0 {
		end = len(text)
	} else {
		end += at
	}
	heading := ""
	for _, l := range strings.Split(text[:start], "\n") {
		if t := strings.TrimLeft(l, " "); strings.HasPrefix(t, "#") {
			heading = strings.TrimSpace(strings.TrimLeft(t, "#"))
		}
	}
	line := []rune(text[start:end])
	pos := utf8.RuneCountInString(text[start:at])
	from, to := 0, len(line)
	if to-from > 160 {
		from = max(0, pos-60)
		to = min(len(line), from+160)
	}
	out := strings.TrimSpace(string(line[from:to]))
	if from > 0 {
		out = "…" + out
	}
	if to < len(line) {
		out += "…"
	}
	return heading, out
}
