package agentops

import (
	"bytes"
	"io"
	"mime"
	"mime/multipart"
	"testing"
)

func TestUpload(t *testing.T) {
	for _, id := range []string{"", "page"} {
		u, err := EncodeUpload("/api/teams/t", id, map[string]any{"kind": "html"}, []File{{"index.html", []byte("html")}, {"img/a.png", []byte{0, 255}}})
		if err != nil {
			t.Fatal(err)
		}
		want := "/api/teams/t/artifacts"
		if id != "" {
			want += "/page/versions"
		}
		if u.Path != want {
			t.Fatal(u.Path)
		}
		_, p, err := mime.ParseMediaType(u.ContentType)
		if err != nil {
			t.Fatal(err)
		}
		r := multipart.NewReader(bytes.NewReader(u.Body), p["boundary"])
		for _, f := range []File{{"meta", []byte(`{"kind":"html"}`)}, {"index.html", []byte("html")}, {"img/a.png", []byte{0, 255}}} {
			part, err := r.NextPart()
			if err != nil {
				t.Fatal(err)
			}
			data, err := io.ReadAll(part)
			if err != nil || part.FormName() != f.Path || !bytes.Equal(data, f.Data) {
				t.Fatal(f.Path, err)
			}
		}
		if _, err := r.NextPart(); err != io.EOF {
			t.Fatal(err)
		}
	}
}

func TestRecordAndSearch(t *testing.T) {
	if Record("/team", "a", "docs/items/a?b") != "/team/artifacts/a/state/docs%2Fitems%2Fa%3Fb" {
		t.Fatal("unescaped path")
	}
	if Search("/team", "a&b", "q/1") != "/team/knowledge/search?before=q%2F1&q=a%26b" {
		t.Fatal("lost cursor or query")
	}
}
