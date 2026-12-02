package db

import (
	"context"
	"crypto/rand"
	"strconv"
	"strings"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/hook"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Every account has a handle (ADR 0083). The hook gives one to an account
// created without one, whichever path creates it, and AssignHandles to the
// accounts from before the column.

// FreeHandle is base, or base with -2, -3 and so on, whichever no account
// holds yet; with no base it is user- and six random characters.
func FreeHandle(ctx context.Context, c *ent.Client, base string) (string, error) {
	for n := 1; ; n++ {
		h := base
		switch {
		case base == "":
			h = "user-" + randomHandle(6)
		case n > 1:
			suffix := "-" + strconv.Itoa(n)
			h = strings.TrimRight(base[:min(len(base), 32-len(suffix))], "_-") + suffix
		}
		taken, err := c.User.Query().Where(user.Handle(h)).Exist(ctx)
		if err != nil || !taken {
			return h, err
		}
	}
}

func randomHandle(n int) string {
	const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"
	b := make([]byte, n)
	_, _ = rand.Read(b)
	for i := range b {
		b[i] = alphabet[int(b[i])%len(alphabet)]
	}
	return string(b)
}

// handles gives an account created without a handle the one its email or
// name gives it. Two accounts created at once from the same name may both
// find it free; the second insert then fails on the unique index and its
// caller's request fails, to be tried again.
func handles(next ent.Mutator) ent.Mutator {
	return hook.UserFunc(func(ctx context.Context, m *ent.UserMutation) (ent.Value, error) {
		if _, set := m.Handle(); !set {
			var email, name *string
			if v, ok := m.Email(); ok {
				email = &v
			}
			if v, ok := m.Name(); ok {
				name = &v
			}
			h, err := FreeHandle(ctx, m.Client(), wire.HandleOf(email, name))
			if err != nil {
				return nil, err
			}
			m.SetHandle(h)
		}
		return next.Mutate(ctx, m)
	})
}

// AssignHandles gives every account still without a handle the one its email
// or name gives it, oldest first. It runs at every start; processes starting
// together each write only a row still without one, and one that loses a
// handle to another tries again.
func AssignHandles(ctx context.Context, c *ent.Client) (int, error) {
	rows, err := c.User.Query().Where(user.HandleIsNil()).
		Order(ent.Asc(user.FieldCreatedAt), ent.Asc(user.FieldID)).All(ctx)
	if err != nil {
		return 0, err
	}
	assigned := 0
	for _, u := range rows {
		for attempt := 1; ; attempt++ {
			h, err := FreeHandle(ctx, c, wire.HandleOf(u.Email, u.Name))
			if err != nil {
				return assigned, err
			}
			n, err := c.User.Update().Where(user.ID(u.ID), user.HandleIsNil()).SetHandle(h).Save(ctx)
			if ent.IsConstraintError(err) && attempt < 5 {
				continue
			}
			if err != nil {
				return assigned, err
			}
			assigned += n
			break
		}
	}
	return assigned, nil
}
