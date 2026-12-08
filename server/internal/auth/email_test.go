package auth_test

import (
	"bufio"
	"context"
	"encoding/base64"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net"
	"net/mail"
	"strings"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// received is what one SMTP session delivered.
type received struct {
	from, to string
	data     string
}

// fakeSMTP is just enough of an SMTP server: no STARTTLS, no AUTH. With
// refuseRcpt it answers every RCPT with 550.
func fakeSMTP(t *testing.T, refuseRcpt bool) (string, <-chan received) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	out := make(chan received, 1)
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			go serveSMTP(conn, refuseRcpt, out)
		}
	}()
	return "smtp://" + ln.Addr().String(), out
}

func serveSMTP(conn net.Conn, refuseRcpt bool, out chan<- received) {
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(10 * time.Second))
	r := bufio.NewReader(conn)
	reply := func(s string) { fmt.Fprint(conn, s+"\r\n") }
	var msg received
	reply("220 fake ESMTP")
	for {
		line, err := r.ReadString('\n')
		if err != nil {
			return
		}
		line = strings.TrimRight(line, "\r\n")
		verb := strings.ToUpper(strings.SplitN(line, " ", 2)[0])
		switch {
		case verb == "EHLO":
			reply("250-fake")
			reply("250 8BITMIME")
		case verb == "HELO", verb == "RSET", verb == "NOOP":
			reply("250 ok")
		case strings.HasPrefix(strings.ToUpper(line), "MAIL FROM:"):
			msg.from = between(line, "<", ">")
			reply("250 ok")
		case strings.HasPrefix(strings.ToUpper(line), "RCPT TO:"):
			if refuseRcpt {
				reply("550 no such mailbox")
				continue
			}
			msg.to = between(line, "<", ">")
			reply("250 ok")
		case verb == "DATA":
			reply("354 go ahead")
			var b strings.Builder
			for {
				l, err := r.ReadString('\n')
				if err != nil {
					return
				}
				if l == ".\r\n" {
					break
				}
				b.WriteString(strings.TrimPrefix(l, "."))
			}
			msg.data = b.String()
			reply("250 queued")
			out <- msg
		case verb == "QUIT":
			reply("221 bye")
			return
		default:
			reply("502 not implemented")
		}
	}
}

func between(s, open, close string) string {
	i, j := strings.Index(s, open), strings.LastIndex(s, close)
	if i < 0 || j <= i {
		return ""
	}
	return s[i+1 : j]
}

func TestSMTPSendsTheCode(t *testing.T) {
	url, got := fakeSMTP(t, false)
	m := auth.SMTP{URL: url, From: "codes@example.test"}
	if err := m.SendCode(context.Background(), "a@example.test", "123456", "en"); err != nil {
		t.Fatal(err)
	}
	var msg received
	select {
	case msg = <-got:
	case <-time.After(5 * time.Second):
		t.Fatal("no message reached the server")
	}
	if msg.from != "codes@example.test" || msg.to != "a@example.test" {
		t.Fatalf("envelope from %q to %q", msg.from, msg.to)
	}
	parsed, err := mail.ReadMessage(strings.NewReader(msg.data))
	if err != nil {
		t.Fatalf("message: %v\n%s", err, msg.data)
	}
	from, err := mail.ParseAddress(parsed.Header.Get("From"))
	if err != nil || from.Address != "codes@example.test" || from.Name != "DSH Teamwork" {
		t.Errorf("From: %q", parsed.Header.Get("From"))
	}
	if parsed.Header.Get("To") != "a@example.test" {
		t.Errorf("To: %q", parsed.Header.Get("To"))
	}
	if !strings.Contains(parsed.Header.Get("Subject"), "123456") {
		t.Errorf("Subject: %q", parsed.Header.Get("Subject"))
	}
	parts := mimeParts(t, parsed.Header.Get("Content-Type"), parsed.Body)
	if !strings.Contains(parts["text/plain"], "123456") || !strings.Contains(parts["text/html"], ">123456<") {
		t.Errorf("a part holds no code: %v", parts)
	}
	if !strings.Contains(parts["text/html"], `src="cid:`+auth.LogoID+`"`) || !strings.HasPrefix(parts["image/png"], "\x89PNG") {
		t.Errorf("the HTML's mark is not in the message")
	}
}

// mimeParts reads a multipart body into its leaves by content type, decoded
// as a mail client decodes them.
func mimeParts(t *testing.T, contentType string, body io.Reader) map[string]string {
	t.Helper()
	media, params, err := mime.ParseMediaType(contentType)
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]string{}
	if !strings.HasPrefix(media, "multipart/") {
		raw, err := io.ReadAll(body)
		if err != nil {
			t.Fatal(err)
		}
		out[media] = string(raw)
		return out
	}
	r := multipart.NewReader(body, params["boundary"])
	for {
		p, err := r.NextPart()
		if err == io.EOF {
			return out
		}
		if err != nil {
			t.Fatal(err)
		}
		var content io.Reader = p // quoted-printable is undone by NextPart
		if p.Header.Get("Content-Transfer-Encoding") == "base64" {
			content = base64.NewDecoder(base64.StdEncoding, p)
		}
		for k, v := range mimeParts(t, p.Header.Get("Content-Type"), content) {
			out[k] = v
		}
	}
}

// A team's name is its admin's text: the HTML escapes every field, and a
// link that is not a web address is not followed.
func TestEmailEscapesWhatItIsGiven(t *testing.T) {
	html, err := auth.Email{Locale: "zh-CN", Label: "<b>Team</b>", Title: `<script>alert(1)</script>`,
		Facts:  []auth.Fact{{Label: "Points", Value: "6,400 / 8,000", Part: 0.8}},
		Action: &auth.Action{Label: "Review", URL: "javascript:alert(1)"}}.HTML()
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(html, "<script>") || strings.Contains(html, "<b>Team") || strings.Contains(html, `href="javascript:`) {
		t.Fatalf("unescaped:\n%s", html)
	}
	if !strings.Contains(html, `width="80%"`) || !strings.Contains(html, `lang="zh-CN"`) || strings.Contains(html, "The team workspace") {
		t.Fatalf("bar or language wrong:\n%s", html)
	}
}

// A refused message is an error, and the error never carries the code.
func TestSMTPRefusalIsAnErrorWithoutTheCode(t *testing.T) {
	url, _ := fakeSMTP(t, true)
	err := auth.SMTP{URL: url}.SendCode(context.Background(), "a@example.test", "123456", "en")
	if err == nil {
		t.Fatal("a refused recipient was not an error")
	}
	if strings.Contains(err.Error(), "123456") {
		t.Fatalf("the error carries the code: %v", err)
	}
}

func TestSMTPTransactionalIdentifierAndHeaderValidation(t *testing.T) {
	url, delivered := fakeSMTP(t, false)
	sender := auth.SMTP{URL: url, From: "Teamwork <no-reply@example.test>"}
	message := auth.Message{To: "Member <member@example.test>", Subject: "Budget threshold", Email: auth.Email{Title: "Your budget reached 80%.", Lines: []string{"Review your team settings."}}, ID: "budget-stable_123"}
	for range 2 {
		if err := sender.SendMessage(context.Background(), message); err != nil {
			t.Fatal(err)
		}
		select {
		case msg := <-delivered:
			parsed, err := mail.ReadMessage(strings.NewReader(msg.data))
			if err != nil {
				t.Fatal(err)
			}
			if parsed.Header.Get("Message-ID") != "<budget-stable_123@example.test>" || msg.to != "member@example.test" {
				t.Fatalf("unstable identifier or recipient: %+v", msg)
			}
		case <-time.After(5 * time.Second):
			t.Fatal("local SMTP delivery stalled")
		}
	}
	for _, bad := range []auth.Message{
		{To: "member@example.test\r\nBcc: other@example.test", Subject: "Budget"},
		{To: "member@example.test", Subject: "Budget\r\nBcc: other@example.test"},
		{To: "member@example.test", Subject: "Budget", ID: "bad\r\nheader"},
	} {
		if err := sender.SendMessage(context.Background(), bad); err == nil {
			t.Fatal("header injection accepted")
		}
	}
}

func TestSecurityNoticeRequiresTheCurrentVerifiedAddress(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		addr := "member@example.test"
		proof := auth.EmailProof(addr)
		u, _, err := auth.Account(ctx, d.Client, proof)
		if err != nil {
			t.Fatal(err)
		}
		s := &auth.Service{DB: d.Client}
		notice := edition.AccountSecurityNotice{
			ID: "event-1", OccurredAt: time.Date(2026, 12, 6, 8, 30, 0, 0, time.FixedZone("UTC+8", 8*60*60)),
			Titles: map[string]string{"en": "Added", "zh-CN": "Localized title"},
		}
		var messages []auth.Message
		deliver := func() {
			t.Helper()
			err := s.SendSecurityNotice(ctx, u.ID, "https://team.example", notice, func(_ context.Context, m auth.Message) error {
				messages = append(messages, m)
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
		}
		deliver()
		if len(messages) != 0 {
			t.Fatal("provisioned address received a notice")
		}
		proof.MailboxVerified = true
		if _, _, err := auth.Account(ctx, d.Client, proof); err != nil {
			t.Fatal(err)
		}
		d.Client.User.UpdateOneID(u.ID).SetLocale("zh-CN").ExecX(ctx)
		deliver()
		if len(messages) != 1 {
			t.Fatal("verified address did not receive its notice")
		}
		m := messages[0]
		if m.To != addr || m.ID != notice.ID || m.Subject != notice.Titles["zh-CN"] || m.Email.Locale != "zh-CN" {
			t.Fatalf("incorrect envelope: %+v", m)
		}
		html, err := m.Email.HTML()
		if err != nil {
			t.Fatal(err)
		}
		for _, body := range []string{html, m.Email.Text()} {
			if !strings.Contains(body, "2026-12-06 00:30:00 UTC") || !strings.Contains(body, "https://team.example/account/security") {
				t.Fatal("missing time or account security link")
			}
		}
		d.Client.User.UpdateOneID(u.ID).SetEmail("changed@example.test").ExecX(ctx)
		deliver()
		if len(messages) != 1 {
			t.Fatal("proof for the old address authorized the new recipient")
		}
	})
}
