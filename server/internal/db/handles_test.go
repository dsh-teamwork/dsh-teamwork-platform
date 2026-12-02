package db_test

import (
	"context"
	"regexp"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

// Every account gets a handle when it is created, however it is created, and
// a second account deriving the same one takes the next number (ADR 0083).
func TestANewAccountGetsAFreeHandle(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		first := d.Client.User.Create().SetEmail("wei@a.io").SaveX(ctx)
		second := d.Client.User.Create().SetEmail("wei@b.io").SaveX(ctx)
		named := d.Client.User.Create().SetName("Wei").SaveX(ctx)
		chosen := d.Client.User.Create().SetEmail("x@c.io").SetHandle("chosen").SaveX(ctx)
		unnamed := d.Client.User.Create().SetName("\u5f20\u4f1f").SaveX(ctx)
		for _, c := range []struct {
			got  *string
			want string
		}{{first.Handle, "wei"}, {second.Handle, "wei-2"}, {named.Handle, "wei-3"}, {chosen.Handle, "chosen"}} {
			if c.got == nil || *c.got != c.want {
				t.Errorf("handle %v, want %s", c.got, c.want)
			}
		}
		if unnamed.Handle == nil || !regexp.MustCompile(`^user-[a-z0-9]{6}$`).MatchString(*unnamed.Handle) {
			t.Errorf("an account with nothing to derive from: %v", unnamed.Handle)
		}
	})
}

// Accounts from before the column get theirs at the next start, oldest
// first; one that has a handle keeps it.
func TestAssignHandlesFillsOnlyAccountsWithout(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := context.Background()
		at := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
		kept := d.Client.User.Create().SetEmail("ann@a.io").SetCreatedAt(at).SaveX(ctx)
		newer := d.Client.User.Create().SetEmail("bo@b.io").SetCreatedAt(at.Add(2 * time.Minute)).SaveX(ctx)
		older := d.Client.User.Create().SetEmail("bo@a.io").SetCreatedAt(at.Add(time.Minute)).SaveX(ctx)
		d.Client.User.Update().ClearHandle().ExecX(ctx)
		d.Client.User.UpdateOne(kept).SetHandle("ann").ExecX(ctx)

		n, err := db.AssignHandles(ctx, d.Client)
		if err != nil || n != 2 {
			t.Fatalf("assigned %d: %v", n, err)
		}
		for id, want := range map[string]string{kept.ID: "ann", older.ID: "bo", newer.ID: "bo-2"} {
			if got := d.Client.User.GetX(ctx, id).Handle; got == nil || *got != want {
				t.Errorf("%s: %v, want %s", id, got, want)
			}
		}
		if n, err := db.AssignHandles(ctx, d.Client); err != nil || n != 0 {
			t.Fatalf("a second start assigned %d: %v", n, err)
		}
	})
}
