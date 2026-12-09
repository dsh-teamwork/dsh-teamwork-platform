package team

import "testing"

// A skill written for another harness reads as the Teamwork plugin reads it
// (frontMatterField in its src/bundled-skills.ts, which holds the same cases).
func TestSkillFrontMatterForms(t *testing.T) {
	manifest := func(description string) []byte {
		return []byte("---\nname: notes\ndescription:" + description + "\nlicense: MIT\n---\nBody\n")
	}
	for form, c := range map[string]struct{ in, want string }{
		"plain":            {" Write notes.", "Write notes."},
		"quoted":           {` "Write: notes."`, "Write: notes."},
		"run on":           {" Write notes\n  from the merged\n  pull requests.", "Write notes from the merged pull requests."},
		"folded":           {" >\n  Write notes\n  from pull requests.\n", "Write notes from pull requests."},
		"folded, stripped": {" >-\n  Write notes.\n\n  Then stop.", "Write notes.\nThen stop."},
		"literal":          {" |\n  Write notes.\n  Then stop.", "Write notes.\nThen stop."},
		"an empty block":   {" >", ""},
	} {
		if got := frontMatterField(manifest(c.in), "description"); got != c.want {
			t.Errorf("%s: %q, want %q", form, got, c.want)
		}
	}
	if name, description, problem := skillFrontMatter(manifest(" >\n  Write notes.")); problem != "" || name != "notes" || description != "Write notes." {
		t.Fatalf("a folded description is refused: %q %q %s", name, description, problem)
	}
	// A refusal names the field.
	if _, _, problem := skillFrontMatter(manifest(" >")); problem != "invalid_skill_description" {
		t.Fatalf("an empty folded description: %q", problem)
	}
	if _, _, problem := skillFrontMatter([]byte("---\nname: Notes\ndescription: x\n---\n")); problem != "invalid_skill_name" {
		t.Fatalf("a bad name: %q", problem)
	}
}
