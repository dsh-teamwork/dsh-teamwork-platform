package edition

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
)

// TrialFeedbackID is the stable ID shared by enrollment and its status endpoint.
func TrialFeedbackID(teamID, userID string) string {
	digest := sha256.Sum256([]byte(teamID + ":" + userID))
	return fmt.Sprintf("feedback-%x", digest[:11])
}

// SystemTeamInput describes a team owned by an account that cannot sign in.
// OwnerID is chosen by the edition and is reused when the team is provisioned
// again after an interrupted bootstrap.
type SystemTeamInput struct {
	ID        string
	OwnerID   string
	OwnerName string
	Name      string
	Locale    string
}

// SystemTeam is a provisioned team and its sign-in-less owner.
type SystemTeam struct {
	ID      string
	Name    string
	OwnerID string
}

// TeamSeed is the small, deliberately limited content shape an edition can
// restore into a team. Models, memberships, budgets and usage are not part of
// it, and everything in it is the owner's. Version applies to every seeded
// resource and is raised when its content changes, so clients synchronize the
// new version: a resource's versions are numbered from Version upward, so a
// seed that gives one fewer versions than before raises Version by at least
// as many.
type TeamSeed struct {
	Version int
	// PreservePublishedContent keeps artifacts and the knowledge library, including their discussions and files.
	PreservePublishedContent bool
	Configs                  []TeamConfigSeed
	Spaces                   []KnowledgeSpaceSeed
	Artifacts                []ArtifactSeed
}

// TeamConfigSeed is a team-owned preset or plugin. Built-in configurations,
// such as the team assistant, are left alone by a reset.
type TeamConfigSeed struct {
	ID   string
	Kind string
	Name string
	Data json.RawMessage
}

// KnowledgeSpaceSeed is a team-readable space and its folders. Attachments
// and member-specific access are outside this seed format.
type KnowledgeSpaceSeed struct {
	ID        string
	Name      string
	Folders   []KnowledgeFolderSeed // a parent before its children
	Templates string                // the folder whose documents the space offers as templates; empty for none
	Edits     string                // how an editor's agent's change lands: "direct" or "review" (ADR 0081)
	Documents []KnowledgeDocumentSeed
}

// KnowledgeFolderSeed is a folder of the space; Parent is empty at its root.
type KnowledgeFolderSeed struct {
	ID     string
	Parent string
	Name   string
}

// KnowledgeDocumentSeed is one Markdown document in Folder (empty: the
// space's root). Versions are its texts, oldest first, the last its current
// one; Comments are threads on that current text, and Proposal is a change
// to it an agent suggested and nobody has decided yet.
type KnowledgeDocumentSeed struct {
	ID       string
	Folder   string
	Title    string
	Versions []KnowledgeVersionSeed
	Comments []KnowledgeCommentSeed
	Proposal *KnowledgeProposalSeed
}

// KnowledgeVersionSeed is one version's text and its one-line note.
type KnowledgeVersionSeed struct {
	Note string
	Text string
}

// KnowledgeCommentSeed opens a thread on Quote, words of the current text
// under the heading whose slug is Anchor; Replies answer it in order.
type KnowledgeCommentSeed struct {
	Quote   string
	Anchor  string
	Body    string
	Replies []string
}

// KnowledgeProposalSeed is a pending change from an agent, on the current
// version.
type KnowledgeProposalSeed struct {
	Note string
	Text string
}

// ArtifactSeed is one team-shared, single-file HTML or SVG artifact.
// Versions are its contents, oldest first, the last its current one.
type ArtifactSeed struct {
	ID       string
	Kind     string
	Title    string
	Versions []ArtifactVersionSeed
}

// ArtifactVersionSeed is one version's file and its one-line note.
type ArtifactVersionSeed struct {
	Note    string
	Content []byte
}

// TeamBudgetPolicy is the small budget shape a system team needs: one team or
// default-member daily/monthly point cap. Member overrides and token caps stay
// with the ordinary budget API.
type TeamBudgetPolicy struct {
	Scope    string
	Period   string
	Timezone string
	Points   string
}
