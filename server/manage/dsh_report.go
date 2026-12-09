package manage

import (
	"context"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relaypairing"
	"sort"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhost"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/relayhostday"
)

// DSHReport exposes aggregate personal-computer operations without exposing an
// account, host id, client id, or machine name to the edition calling it.
func DSHReport(db *ent.Client) func(context.Context, edition.ActivityWindow) (edition.DSHActivityReport, error) {
	return func(ctx context.Context, window edition.ActivityWindow) (edition.DSHActivityReport, error) {
		ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		return dshReport(ctx, db, window)
	}
}

func addBreakdown(groups map[string]int64, value string) {
	if value == "" {
		value = "unknown"
	}
	groups[value]++
}

// breakdown caps unbounded client-reported values while keeping the total exact.
func breakdown(groups map[string]int64) []edition.DeviceBreakdown {
	out := make([]edition.DeviceBreakdown, 0, len(groups))
	for value, count := range groups {
		out = append(out, edition.DeviceBreakdown{Value: value, Count: count})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Count != out[j].Count {
			return out[i].Count > out[j].Count
		}
		return out[i].Value < out[j].Value
	})
	if len(out) <= 50 {
		return out
	}
	var other int64
	for _, row := range out[49:] {
		other += row.Count
	}
	return append(out[:49], edition.DeviceBreakdown{Value: "other", Count: other})
}

func emptyBreakdowns() (map[string]int64, map[string]int64, map[string]int64) {
	return map[string]int64{}, map[string]int64{}, map[string]int64{}
}

func dshReport(ctx context.Context, db *ent.Client, window edition.ActivityWindow) (edition.DSHActivityReport, error) {
	out := edition.DSHActivityReport{
		Days: []edition.DSHHostDay{}, Coverage: map[string]string{"newRegistered": "surviving_records_only"},
		RegisteredDSHVersions: []edition.DeviceBreakdown{}, RegisteredPluginVersions: []edition.DeviceBreakdown{},
		RegisteredOperatingSystem: []edition.DeviceBreakdown{}, OnlineDSHVersions: []edition.DeviceBreakdown{},
		OnlinePluginVersions: []edition.DeviceBreakdown{}, OnlineOperatingSystem: []edition.DeviceBreakdown{},
	}
	dayIndex := map[string]int{}
	for day := window.Start; day.Before(window.End); day = day.AddDate(0, 0, 1) {
		dayIndex[day.Format(time.DateOnly)] = len(out.Days)
		out.Days = append(out.Days, edition.DSHHostDay{Date: day.Format(time.DateOnly)})
	}

	var collection *ent.RelayHostCollection
	collection, err := db.RelayHostCollection.Get(ctx, "current")
	if ent.IsNotFound(err) {
		err = nil
	}
	if err != nil {
		return edition.DSHActivityReport{}, err
	}
	if collection != nil {
		started := collection.CreatedAt.UTC()
		out.CollectionStartedAt = &started
		startDay := started.Truncate(24 * time.Hour)
		for day := window.Start; day.Before(window.End); day = day.AddDate(0, 0, 1) {
			if day.Before(startDay) {
				continue
			}
			row := &out.Days[dayIndex[day.Format(time.DateOnly)]]
			zero := int64(0)
			row.Active = &zero
			row.DSHVersions = []edition.DeviceBreakdown{}
			row.PluginVersions = []edition.DeviceBreakdown{}
			row.OperatingSystem = []edition.DeviceBreakdown{}
			if day.Equal(startDay) {
				row.Coverage = "collection_partial"
			}
		}
	}

	hosts, err := db.RelayHost.Query().Select(
		relayhost.FieldID, relayhost.FieldCreatedAt, relayhost.FieldDshVersion, relayhost.FieldPluginVersion,
		relayhost.FieldOs, relayhost.FieldPresenceExpiresAt,
	).All(ctx)
	if err != nil {
		return edition.DSHActivityReport{}, err
	}
	registeredDSH, registeredPlugin, registeredOS := emptyBreakdowns()
	onlineDSH, onlinePlugin, onlineOS := emptyBreakdowns()
	for _, host := range hosts {
		out.Registered++
		online := host.PresenceExpiresAt != nil && host.PresenceExpiresAt.After(window.AsOf)
		if online {
			out.Online++
		}
		plugin, os := "", ""
		if host.PluginVersion != nil {
			plugin = *host.PluginVersion
		}
		if host.Os != nil {
			os = string(*host.Os)
		}
		addBreakdown(registeredDSH, host.DshVersion)
		addBreakdown(registeredPlugin, plugin)
		addBreakdown(registeredOS, os)
		if online {
			addBreakdown(onlineDSH, host.DshVersion)
			addBreakdown(onlinePlugin, plugin)
			addBreakdown(onlineOS, os)
		}
		date := host.CreatedAt.UTC().Format(time.DateOnly)
		if index, ok := dayIndex[date]; ok {
			out.Days[index].NewRegistered++
		}
	}
	out.RegisteredDSHVersions = breakdown(registeredDSH)
	out.RegisteredPluginVersions = breakdown(registeredPlugin)
	out.RegisteredOperatingSystem = breakdown(registeredOS)
	out.OnlineDSHVersions = breakdown(onlineDSH)
	out.OnlinePluginVersions = breakdown(onlinePlugin)
	out.OnlineOperatingSystem = breakdown(onlineOS)

	// Reconstruct end-of-day stock from surviving confirmed pairing intervals.
	pairs, err := db.RelayPairing.Query().Where(relaypairing.ConfirmedAtNotNil(), relaypairing.Or(relaypairing.RevokedAtIsNil(), relaypairing.RevokedAtGTE(window.Start))).Select(relaypairing.FieldHostID, relaypairing.FieldConfirmedAt, relaypairing.FieldRevokedAt).All(ctx)
	if err != nil {
		return edition.DSHActivityReport{}, err
	}
	byHost := map[string][]*ent.RelayPairing{}
	for _, p := range pairs {
		byHost[p.HostID] = append(byHost[p.HostID], p)
	}
	countAt := func(at time.Time) int64 {
		var n int64
		for _, host := range hosts {
			for _, p := range byHost[host.ID] {
				if !p.ConfirmedAt.After(at) && (p.RevokedAt == nil || p.RevokedAt.After(at)) {
					n++
					break
				}
			}
		}
		return n
	}
	out.Paired = countAt(window.AsOf)
	for i := range out.Days {
		at := window.Start.AddDate(0, 0, i+1).Add(-time.Nanosecond)
		if at.After(window.AsOf) {
			at = window.AsOf
		}
		out.Days[i].Paired = countAt(at)
	}
	if collection == nil {
		return out, nil
	}
	rows, err := db.RelayHostDay.Query().Where(
		relayhostday.DayGTE(window.Start), relayhostday.DayLT(window.End),
	).Select(relayhostday.FieldDay, relayhostday.FieldDshVersion, relayhostday.FieldPluginVersion, relayhostday.FieldOs).All(ctx)
	if err != nil {
		return edition.DSHActivityReport{}, err
	}
	dshByDay := map[string]map[string]int64{}
	pluginByDay := map[string]map[string]int64{}
	osByDay := map[string]map[string]int64{}
	for _, row := range rows {
		date := row.Day.UTC().Format(time.DateOnly)
		index, ok := dayIndex[date]
		if !ok || out.Days[index].Active == nil {
			continue
		}
		*out.Days[index].Active++
		if dshByDay[date] == nil {
			dshByDay[date], pluginByDay[date], osByDay[date] = emptyBreakdowns()
		}
		plugin, os := "", ""
		if row.PluginVersion != nil {
			plugin = *row.PluginVersion
		}
		if row.Os != nil {
			os = string(*row.Os)
		}
		addBreakdown(dshByDay[date], row.DshVersion)
		addBreakdown(pluginByDay[date], plugin)
		addBreakdown(osByDay[date], os)
	}
	for date, index := range dayIndex {
		if out.Days[index].Active == nil {
			continue
		}
		out.Days[index].DSHVersions = breakdown(dshByDay[date])
		out.Days[index].PluginVersions = breakdown(pluginByDay[date])
		out.Days[index].OperatingSystem = breakdown(osByDay[date])
	}
	return out, nil
}
