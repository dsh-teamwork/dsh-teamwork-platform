// Package pageselection validates the range shared by page actions.
package pageselection

import (
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

// Check returns only the selected range, never surrounding page content.
// Browser offsets count UTF-16 units. The caller checks the page and version.
func Check(quote, anchor string) (canonical string, valid bool) {
	if quote == "" || strings.TrimSpace(quote) != quote || utf8.RuneCountInString(quote) > 500 || utf8.RuneCountInString(anchor) > 500 {
		return "", false
	}
	var span struct{ Start, End *int64 }
	if json.Unmarshal([]byte(anchor), &span) != nil || span.Start == nil || span.End == nil {
		return "", false
	}
	start, end := *span.Start, *span.End
	if start < 0 || end <= start || end > 1<<53-1 || end-start != int64(len(utf16.Encode([]rune(quote)))) {
		return "", false
	}
	return fmt.Sprintf(`{"start":%d,"end":%d}`, start, end), true
}
