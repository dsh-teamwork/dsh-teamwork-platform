package httpapi_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// Signing out always ends the browser's login, even when an edition's cleanup fails.
func TestSignOutSurvivesEditionCleanup(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		var seen []string
		failing := func(_ context.Context, who *edition.Identity) error {
			seen = append(seen, who.SessionID)
			return errors.New("grant store unavailable")
		}
		e := start(t, d, options{signOuts: []func(context.Context, *edition.Identity) error{failing}})
		b := e.admin("ada@example.com")
		digest := sha256.Sum256([]byte(b.cookie("dsh-teamwork-session")))
		session := hex.EncodeToString(digest[:])
		must(t, b.post("/api/auth/sign-out", nil), 204)
		if s := must(t, b.get("/api/auth/session"), 200); s["user"] != nil {
			t.Fatalf("still signed in: %v", s)
		}
		if len(seen) != 1 || seen[0] != session {
			t.Fatalf("cleanup saw %v, want the login %s", seen, session)
		}
	})
}
