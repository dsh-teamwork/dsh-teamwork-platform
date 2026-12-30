package knowledge

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"
)

// The oneOf branches of WorkNotesInput. A missing move destination is not
// the root, and an update must never silently accept a change of location.
var noteFields = map[string]struct{ required, optional string }{
	"tree": {}, "list": {}, "archived": {}, "cloud_status": {},
	"cloud_set":     {"enabled", ""},
	"search":        {"query", ""},
	"read":          {"documentId", "version"},
	"new_folder":    {"title", "folderId"},
	"rename_folder": {"folderId title", ""},
	"delete_folder": {"folderId", ""},
	"create":        {"title text", "folderId note"},
	"update":        {"documentId baseVersion text", "note"},
	"move":          {"documentId folderId", "revision"},
	"rename":        {"documentId title", ""},
	"restore":       {"documentId version baseVersion", ""},
	"archive":       {"documentId", ""},
	"unarchive":     {"documentId", "destination"},
}

func (in *NotesInput) UnmarshalJSON(data []byte) error {
	type plain NotesInput
	var v plain
	if err := json.Unmarshal(data, &v); err != nil {
		return err
	}
	rule, ok := noteFields[v.Action]
	if !ok {
		return fmt.Errorf("unknown work note action")
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		return err
	}
	delete(fields, "action")
	for _, key := range strings.Fields(rule.required) {
		if _, ok := fields[key]; !ok {
			return fmt.Errorf("missing %s", key)
		}
	}
	allowed := strings.Fields(rule.required + " " + rule.optional)
	for key, raw := range fields {
		if !slices.Contains(allowed, key) || string(raw) == "null" {
			return fmt.Errorf("invalid field for %s", v.Action)
		}
		switch key {
		case "documentId", "revision", "title", "query":
			if string(raw) == `""` {
				return fmt.Errorf("empty %s", key)
			}
		case "baseVersion":
			if v.BaseVersion < 1 {
				return fmt.Errorf("invalid baseVersion")
			}
		case "version":
			if v.Version < 0 || v.Action == "restore" && v.Version == 0 {
				return fmt.Errorf("invalid version")
			}
		}
	}
	limit := 120
	if v.Action == "new_folder" || v.Action == "rename_folder" {
		limit = 80
	}
	if utf8.RuneCountInString(v.Title) > limit || utf8.RuneCountInString(v.Query) > 100 || utf8.RuneCountInString(v.Note) > 200 {
		return fmt.Errorf("work note field too long")
	}
	*in = NotesInput(v)
	return nil
}
