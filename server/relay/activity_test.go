package relay

import (
	"context"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhostday"
)

func TestHostActivityPresenceAndRetention(t *testing.T) {
	each(t, func(t *testing.T, w *world) {
		ctx := context.Background()
		first := w.host(w.ada, "activity-host")
		hostID := first.hostID()
		before := w.r.db.RelayHost.GetX(ctx, hostID)
		if before.PresenceExpiresAt == nil || !before.PresenceExpiresAt.After(time.Now()) {
			t.Fatalf("connected host has no live lease: %v", before.PresenceExpiresAt)
		}
		day := w.r.db.RelayHostDay.Query().Where(relayhostday.HostID(hostID)).OnlyX(ctx)
		if w.r.db.RelayHostCollection.GetX(ctx, "current").CreatedAt.IsZero() {
			t.Fatal("collection start was not recorded")
		}

		// A same-computer replacement keeps one day row and its first sighting.
		second := w.host(w.ada, "activity-host")
		if second.hostID() != hostID {
			t.Fatal("replacement created another host")
		}
		select {
		case <-first.closed:
		case <-time.After(2 * time.Second):
			t.Fatal("replaced socket stayed open")
		}
		after := w.r.db.RelayHostDay.Query().Where(relayhostday.HostID(hostID)).OnlyX(ctx)
		if w.r.db.RelayHostDay.Query().Where(relayhostday.HostID(hostID)).CountX(ctx) != 1 || !after.FirstSeenAt.Equal(day.FirstSeenAt) {
			t.Fatal("a replacement duplicated or restarted the host day")
		}
		if got := w.r.db.RelayHost.GetX(ctx, hostID).PresenceExpiresAt; got == nil || !got.After(time.Now()) {
			t.Fatalf("stale departure cleared the replacement's lease: %v", got)
		}

		second.c.CloseNow()
		select {
		case <-second.closed:
		case <-time.After(2 * time.Second):
			t.Fatal("second socket stayed open")
		}
		deadline := time.Now().Add(2 * time.Second)
		for {
			lease := w.r.db.RelayHost.GetX(ctx, hostID).PresenceExpiresAt
			if lease != nil && !lease.After(time.Now()) {
				break
			}
			if time.Now().After(deadline) {
				t.Fatalf("clean departure left the host online: %v", lease)
			}
			time.Sleep(10 * time.Millisecond)
		}

		today := utcDay(time.Now())
		w.r.db.RelayHostDay.Create().SetHostID("old-host").SetDay(today.AddDate(0, 0, -hostDayRetentionDays-1)).
			SetFirstSeenAt(today.AddDate(0, 0, -hostDayRetentionDays-1)).SetLastSeenAt(today).SetDshVersion("old").ExecX(ctx)
		w.r.prunedDay = ""
		if err := w.r.pruneHostDays(ctx, time.Now()); err != nil {
			t.Fatal(err)
		}
		if w.r.db.RelayHostDay.Query().Where(relayhostday.HostID("old-host")).ExistX(ctx) {
			t.Fatal("expired host activity remains")
		}
	})
}
