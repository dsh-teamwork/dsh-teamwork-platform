package auth

import (
	"bytes"
	"context"
	"embed"
	"encoding/base64"
	"encoding/json"
	"html/template"
	"mime/multipart"
	"mime/quotedprintable"
	"net/textproto"
	"strings"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
)

// Every email the server sends is one Email in one layout (mail.html): the
// mark and the name, a white card holding what this message says, and under
// it why this address received it. A message fills the parts it needs and
// leaves the rest empty; its plain-text twin is drawn from the same fields, so
// the two never say different things.
type Email struct {
	Locale  string   // en or zh-CN: the layout's own words, and the page's lang
	Label   string   // above the title, beside an amber dot: what kind of notice this is
	Title   string   // the one line a reader takes away
	Lines   []string // paragraphs under the title
	Code    string   // a code to type, drawn large
	Facts   []Fact   // label and value rows, in a bordered box
	Note    string   // under the code or the facts
	Action  *Action  // the one button, with its address beneath for a client that will not open it
	Caution string   // quiet, under a rule: what to do if this was unexpected
	Reason  string   // outside the card: why this address received it
}

// Fact is one row; Part in (0, 1] also draws how much of a limit is spent.
type Fact struct {
	Label, Value string
	Part         float64
}

// Action is the message's one button.
type Action struct{ Label, URL string }

// LogoID is the Content-ID of the mark the HTML shows, sent inside the
// message rather than linked, so no image is fetched to read it and a
// self-hosted instance on a private address shows it too.
const LogoID = "logo@dsh-teamwork"

var (
	//go:embed mail.html
	layoutSource string
	layout       = template.Must(template.New("mail").Parse(layoutSource))
	//go:embed mail-logo.png
	logoPNG []byte
	//go:embed messages/*.json
	mailMessages embed.FS
)

// mailWords are the layout's own words and the sign-in code's, in one locale.
type mailWords struct {
	SecurityLabel, SecurityTime, SecurityAction, SecurityCaution, SecurityReason string
	Tagline, Fallback                                                            string
	CodeSubject, CodeTitle, CodeLine, CodeNote, CodeCaution, CodeReason          string
}

func wordsFor(locale string) mailWords {
	if locale != "zh-CN" {
		locale = "en"
	}
	raw, err := mailMessages.ReadFile("messages/" + locale + ".json")
	if err != nil {
		panic(err) // embedded: a missing file is a build that cannot run
	}
	var w mailWords
	if err := json.Unmarshal(raw, &w); err != nil {
		panic(err)
	}
	return w
}

// SendSecurityNotice resolves the recipient and language on the server. A
// removed account or an address without matching proof has no recipient.
func (s *Service) SendSecurityNotice(ctx context.Context, id, appURL string, notice edition.AccountSecurityNotice, send func(context.Context, Message) error) error {
	u, err := s.DB.User.Get(ctx, id)
	if ent.IsNotFound(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if u.Email == nil || u.VerifiedEmail == nil || *u.VerifiedEmail != *u.Email {
		return nil
	}
	locale := "en"
	if u.Locale != nil && *u.Locale == "zh-CN" {
		locale = "zh-CN"
	}
	w := wordsFor(locale)
	title := notice.Titles[locale]
	return send(ctx, Message{To: *u.Email, ID: notice.ID, Subject: title, Email: Email{
		Locale: locale, Label: w.SecurityLabel, Title: title,
		Facts:   []Fact{{Label: w.SecurityTime, Value: notice.OccurredAt.UTC().Format("2006-01-02 15:04:05 UTC")}},
		Action:  &Action{Label: w.SecurityAction, URL: strings.TrimRight(appURL, "/") + "/account/security"},
		Caution: w.SecurityCaution, Reason: w.SecurityReason,
	}})
}

// HTML is the message as the layout draws it. Every field is escaped:
// a team's name is its admin's text.
func (e Email) HTML() (string, error) {
	type fact struct {
		Label, Value string
		Percent      int
	}
	facts := make([]fact, len(e.Facts))
	for i, f := range e.Facts {
		facts[i] = fact{Label: f.Label, Value: f.Value, Percent: percent(f.Part)}
	}
	var b bytes.Buffer
	err := layout.Execute(&b, struct {
		Email
		Facts             []fact
		Tagline, Fallback string
		Logo              template.URL
	}{e, facts, wordsFor(e.Locale).Tagline, wordsFor(e.Locale).Fallback, template.URL("cid:" + LogoID)})
	return b.String(), err
}

// Text is the same message for a client that reads no HTML.
func (e Email) Text() string {
	words := wordsFor(e.Locale)
	var parts []string
	add := func(s string) {
		if s != "" {
			parts = append(parts, s)
		}
	}
	add(e.Label)
	add(e.Title)
	for _, line := range e.Lines {
		add(line)
	}
	if e.Code != "" {
		add("    " + e.Code)
	}
	var facts []string
	for _, f := range e.Facts {
		facts = append(facts, f.Label+": "+f.Value)
	}
	add(strings.Join(facts, "\n"))
	add(e.Note)
	if e.Action != nil {
		add(e.Action.Label + ": " + e.Action.URL)
	}
	add(e.Caution)
	add(strings.TrimSpace("--\n" + e.Reason + "\nDSH Teamwork · " + words.Tagline))
	return strings.Join(parts, "\n\n") + "\n"
}

// percent is how much of the bar a part fills: at least a sliver, never more
// than all of it, and none for no part.
func percent(part float64) int {
	if part <= 0 {
		return 0
	}
	return max(2, min(100, int(part*100+0.5)))
}

// mime is the message body and its Content-Type: the text and the HTML as
// alternatives, the HTML beside the mark it shows. Both are quoted-printable,
// so no line outgrows what SMTP carries.
func (e Email) mime() (body, contentType string, err error) {
	html, err := e.HTML()
	if err != nil {
		return "", "", err
	}
	var b bytes.Buffer
	outer := multipart.NewWriter(&b)
	if err := quoted(outer, "text/plain; charset=utf-8", e.Text()); err != nil {
		return "", "", err
	}
	var related bytes.Buffer
	inner := multipart.NewWriter(&related)
	if err := quoted(inner, "text/html; charset=utf-8", html); err != nil {
		return "", "", err
	}
	logo, err := inner.CreatePart(textproto.MIMEHeader{
		"Content-Type":              {"image/png"},
		"Content-Transfer-Encoding": {"base64"},
		"Content-ID":                {"<" + LogoID + ">"},
		"Content-Disposition":       {`inline; filename="dsh-teamwork.png"`},
	})
	if err != nil {
		return "", "", err
	}
	encoded := base64.StdEncoding.EncodeToString(logoPNG)
	for len(encoded) > 76 {
		logo.Write([]byte(encoded[:76] + "\r\n"))
		encoded = encoded[76:]
	}
	logo.Write([]byte(encoded + "\r\n"))
	if err := inner.Close(); err != nil {
		return "", "", err
	}
	part, err := outer.CreatePart(textproto.MIMEHeader{"Content-Type": {`multipart/related; type="text/html"; boundary="` + inner.Boundary() + `"`}})
	if err != nil {
		return "", "", err
	}
	part.Write(related.Bytes())
	if err := outer.Close(); err != nil {
		return "", "", err
	}
	return b.String(), `multipart/alternative; boundary="` + outer.Boundary() + `"`, nil
}

func quoted(w *multipart.Writer, contentType, text string) error {
	part, err := w.CreatePart(textproto.MIMEHeader{"Content-Type": {contentType}, "Content-Transfer-Encoding": {"quoted-printable"}})
	if err != nil {
		return err
	}
	q := quotedprintable.NewWriter(part)
	if _, err := q.Write([]byte(text)); err != nil {
		return err
	}
	return q.Close()
}
