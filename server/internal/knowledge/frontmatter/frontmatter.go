// Package frontmatter reads a knowledge document's YAML front matter
// (docs/tech/knowledge.md, "Format"), for the knowledge rules and for the
// team reset that writes seeded documents, which the knowledge package
// cannot be imported into.
package frontmatter

import (
	"regexp"
	"strings"
	"unicode/utf8"

	"gopkg.in/yaml.v3"
)

// Pattern is a text's YAML front matter with its fences, as the console's
// splitFrontMatter reads it.
var Pattern = regexp.MustCompile(`^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)`)

// Icon is a text's front matter `icon`, which the tree shows beside the
// title: empty for none, for front matter that does not parse, or for a
// value longer than the column holds.
func Icon(text string) string {
	fm := Pattern.FindString(text)
	if fm == "" {
		return ""
	}
	var props struct {
		Icon any `yaml:"icon"`
	}
	body := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(fm), "---"), "---")
	if yaml.Unmarshal([]byte(body), &props) != nil {
		return ""
	}
	icon, _ := props.Icon.(string)
	icon = strings.TrimSpace(icon)
	if utf8.RuneCountInString(icon) > 32 {
		return ""
	}
	return icon
}
