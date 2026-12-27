package app

import (
	"context"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestVerifiedEmail(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		lookup := NewUsers(d.Client).(interface {
			VerifiedEmail(context.Context, string) (string, error)
		})
		ctx := t.Context()
		check := func(want string) {
			t.Helper()
			if got, err := lookup.VerifiedEmail(ctx, "member"); err != nil || got != want {
				t.Fatalf("VerifiedEmail = %q, %v; want %q, nil", got, err, want)
			}
		}
		const email = "member@example.com"
		check("")
		d.Client.User.Create().SetID("member").SetEmail(email).SaveX(ctx)
		check("")
		d.Client.User.UpdateOneID("member").SetVerifiedEmail(email).SaveX(ctx)
		check(email)
		d.Client.User.UpdateOneID("member").SetEmail("other@example.com").SaveX(ctx)
		check("")
		d.Client.User.UpdateOneID("member").ClearEmail().SaveX(ctx)
		check("")
	})
}
