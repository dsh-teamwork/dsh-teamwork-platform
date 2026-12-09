package objectstore

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/artifactfile"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/knowledgeattachment"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/objectcleanup"
)

// QueueCleanup records the references removed in the metadata transaction.
func QueueCleanup(ctx context.Context, tx *ent.Tx, team, kind string, digests []string) (*ent.ObjectCleanup, error) {
	if len(digests) == 0 {
		return nil, nil
	}
	return tx.ObjectCleanup.Create().SetTeamID(team).SetKind(kind).SetDigests(digests).Save(ctx)
}

// Release deletes job's objects that nothing names any longer, then job. It
// checks the references again on every attempt; a failure leaves job queued.
// Without a store there is nothing to release, so job only goes.
func Release(ctx context.Context, db *ent.Client, store Store, job *ent.ObjectCleanup) error {
	if job == nil {
		return nil
	}
	for _, digest := range job.Digests {
		if store == nil {
			break
		}
		var named bool
		var err error
		switch job.Kind {
		case "pages":
			named, err = db.ArtifactFile.Query().Where(artifactfile.TeamID(job.TeamID), artifactfile.Digest(digest)).Exist(ctx)
		case "knowledge":
			named, err = db.KnowledgeAttachment.Query().Where(knowledgeattachment.TeamID(job.TeamID), knowledgeattachment.Digest(digest)).Exist(ctx)
		default:
			return fmt.Errorf("unknown cleanup kind %q", job.Kind)
		}
		if err != nil {
			return err
		}
		if !named {
			if err := store.DeleteObject(ctx, job.TeamID, job.Kind, digest); err != nil {
				return err
			}
		}
	}
	_, err := db.ObjectCleanup.Delete().Where(objectcleanup.ID(job.ID)).Exec(ctx)
	return err
}

// TryRelease also runs on the request path so healthy storage releases objects promptly.
func TryRelease(ctx context.Context, db *ent.Client, store Store, job *ent.ObjectCleanup) {
	if job == nil {
		return
	}
	step, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err := Release(step, db, store, job); err != nil {
		slog.Warn("object cleanup queued for retry", "job", job.ID, "error", err)
	}
}

// RetryCleanup releases every queued job, a hundred at a time; the hourly
// maintenance in app.go calls it.
func RetryCleanup(ctx context.Context, db *ent.Client, store Store) error {
	var failures []error
	after := ""
	for {
		q := db.ObjectCleanup.Query().Order(ent.Asc(objectcleanup.FieldID)).Limit(100)
		if after != "" {
			q.Where(objectcleanup.IDGT(after))
		}
		jobs, err := q.All(ctx)
		if err != nil {
			return errors.Join(append(failures, err)...)
		}
		for _, job := range jobs {
			if err := Release(ctx, db, store, job); err != nil {
				failures = append(failures, err)
			}
		}
		if len(jobs) < 100 {
			return errors.Join(failures...)
		}
		after = jobs[len(jobs)-1].ID
	}
}
