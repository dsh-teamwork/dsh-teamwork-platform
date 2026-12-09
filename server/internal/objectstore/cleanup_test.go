package objectstore_test

import (
	"context"
	"errors"
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/objectstore"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

type failingDeletion struct{ objectstore.Local }

func (failingDeletion) DeleteObject(context.Context, string, string, string) error {
	return errors.New("temporary storage outage")
}

func TestObjectDeletionSurvivesStorageFailure(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := t.Context()
		tx, err := d.Client.Tx(ctx)
		if err != nil {
			t.Fatal(err)
		}
		job, err := objectstore.QueueCleanup(ctx, tx, "team", "pages", []string{"digest"})
		if err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(); err != nil {
			t.Fatal(err)
		}
		store := objectstore.Local{Dir: t.TempDir()}
		if err := objectstore.Release(ctx, d.Client, failingDeletion{store}, job); err == nil {
			t.Fatal("missing storage failure")
		}
		if n := d.Client.ObjectCleanup.Query().CountX(ctx); n != 1 {
			t.Fatalf("pending jobs %d", n)
		}
		if err := objectstore.RetryCleanup(ctx, d.Client, store); err != nil {
			t.Fatal(err)
		}
		if n := d.Client.ObjectCleanup.Query().CountX(ctx); n != 0 {
			t.Fatalf("jobs after retry %d", n)
		}
	})
}

// Without an object store nothing waits to be released, so a queued job goes
// instead of staying queued for ever.
func TestCleanupWithoutAStoreLeavesNoJob(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		ctx := t.Context()
		tx, err := d.Client.Tx(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := objectstore.QueueCleanup(ctx, tx, "team", "knowledge", []string{"digest"}); err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(); err != nil {
			t.Fatal(err)
		}
		if err := objectstore.RetryCleanup(ctx, d.Client, nil); err != nil {
			t.Fatal(err)
		}
		if n := d.Client.ObjectCleanup.Query().CountX(ctx); n != 0 {
			t.Fatalf("jobs without a store %d", n)
		}
	})
}
