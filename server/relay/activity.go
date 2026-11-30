package relay

import (
	"context"
	"log/slog"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhostday"
)

// Host activity remains identifiable for the operator's full date window, then
// ages out. A collection marker separates a real empty day from days before
// this collection existed.
const hostDayRetentionDays = 93

func utcDay(at time.Time) time.Time {
	return time.Date(at.UTC().Year(), at.UTC().Month(), at.UTC().Day(), 0, 0, 0, 0, time.UTC)
}

// startHostActivity marks collection before any host can connect and prunes the
// identifiable history. Concurrent user processes racing to create the marker
// retain the earliest one's creation time.
func (r *relay) startHostActivity() error {
	ctx, cancel := context.WithTimeout(r.ctx, 10*time.Second)
	defer cancel()
	now := time.Now().UTC()
	err := r.db.RelayHostCollection.Create().SetID("current").SetCreatedAt(now).Exec(ctx)
	if err != nil && !ent.IsConstraintError(err) {
		return err
	}
	return r.pruneHostDays(ctx, now)
}

// recordHostDay counts one accepted connection, replacing only the latest
// metadata. The first_seen_at of a host/day survives every later upsert.
func (r *relay) recordHostDay(ctx context.Context, hostID string, h hello, now time.Time) error {
	now = now.UTC()
	if err := r.pruneHostDays(ctx, now); err != nil {
		return err
	}
	day := utcDay(now)
	var os *relayhostday.Os
	if h.os != nil {
		value := relayhostday.Os(*h.os)
		os = &value
	}
	create := r.db.RelayHostDay.Create().SetHostID(hostID).SetDay(day).SetFirstSeenAt(now).
		SetLastSeenAt(now).SetDshVersion(h.dshVersion).SetNillablePluginVersion(h.pluginVersion).SetNillableOs(os)
	return create.OnConflictColumns(relayhostday.FieldDay, relayhostday.FieldHostID).Update(func(u *ent.RelayHostDayUpsert) {
		u.SetLastSeenAt(now).SetDshVersion(h.dshVersion)
		if h.pluginVersion == nil {
			u.ClearPluginVersion()
		} else {
			u.SetPluginVersion(*h.pluginVersion)
		}
		if h.os == nil {
			u.ClearOs()
		} else {
			u.SetOs(relayhostday.Os(*h.os))
		}
	}).Exec(ctx)
}

// pruneHostDays runs at mount and at most once per process/day thereafter. A
// failed prune is retried by the next connection rather than forgotten.
func (r *relay) pruneHostDays(ctx context.Context, now time.Time) error {
	day := utcDay(now).Format(time.DateOnly)
	r.mu.Lock()
	if r.prunedDay == day {
		r.mu.Unlock()
		return nil
	}
	r.prunedDay = day
	r.mu.Unlock()
	cutoff := utcDay(now).AddDate(0, 0, -hostDayRetentionDays)
	_, err := r.db.RelayHostDay.Delete().Where(relayhostday.DayLT(cutoff)).Exec(ctx)
	if err != nil {
		r.mu.Lock()
		r.prunedDay = ""
		r.mu.Unlock()
	}
	return err
}

func (r *relay) presenceExpiry(now time.Time) time.Time {
	return now.UTC().Add(3 * r.pingEvery)
}

// refreshPresence lets the management process share live presence without
// mounting the relay. A replaced socket refreshing the same host is harmless:
// the replacement is connected too.
func (r *relay) refreshPresence(hostID string) {
	if hostID == "" {
		return
	}
	ctx, cancel := context.WithTimeout(r.ctx, r.pingEvery)
	defer cancel()
	if err := r.db.RelayHost.Update().Where(relayhost.ID(hostID)).
		SetPresenceExpiresAt(r.presenceExpiry(time.Now())).Exec(ctx); err != nil && r.ctx.Err() == nil {
		r.logPresence(err)
	}
}

func (r *relay) logPresence(err error) {
	if err != nil {
		slog.Error("relay: could not refresh host presence", "error", err)
	}
}
