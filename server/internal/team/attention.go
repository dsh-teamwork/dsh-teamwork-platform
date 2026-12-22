package team

import (
	"context"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/seenmark"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamjoinrequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// Fresh is what is new to a person in one area of a team since they last
// looked there (docs/tech/architecture.md, "Attention"): how many things, the
// newest one's time, which marking the area seen takes as its through, and
// the time they last looked, null if never, so a list can mark each new row.
type Fresh struct {
	Count     int             `json:"count"`
	Through   *string         `json:"through"`
	Seen      *string         `json:"seen"`
	Documents []FreshDocument `json:"documents,omitempty"`
}

// FreshDocument locates a knowledge dot. Several fresh edits may share one dot.
type FreshDocument struct {
	SpaceID    string `json:"spaceId"`
	DocumentID string `json:"documentId"`
	Through    string `json:"through"`
}

// Since is f with the time it counts from.
func (f Fresh) Since(seen time.Time) Fresh {
	if !seen.IsZero() {
		at := Time(seen)
		f.Seen = &at
	}
	return f
}

// Add counts at, a time as Time writes it, when it is newer than seen; every
// time is compared to the millisecond the API writes, so marking an area seen
// through the newest time it was told of clears it.
func (f *Fresh) Add(at string, seen time.Time) {
	t, err := time.Parse(time.RFC3339Nano, at)
	if err != nil || !t.After(seen) {
		return
	}
	f.Count++
	if f.Through == nil || at > *f.Through {
		f.Through = &at
	}
}

// Seen is how far userID has looked at each of teamID's areas; an area they
// never marked is the zero time, so everything in it is new.
func (s *Service) Seen(ctx context.Context, userID, teamID string) (map[string]time.Time, error) {
	rows, err := s.DB.SeenMark.Query().Where(seenmark.UserID(userID), seenmark.TeamID(teamID)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := map[string]time.Time{}
	for _, r := range rows {
		out[string(r.Area)] = r.SeenAt
	}
	return out, nil
}

// MarkSeen records that userID has looked at area in teamID through the time
// through, which never moves a mark back nor past now. Each client sends the
// through the attention it showed was read with, so something that changed
// after that read is still new.
func (s *Service) MarkSeen(ctx context.Context, userID, teamID, area, through string) error {
	if _, err := s.RequireMembership(ctx, userID, teamID, false); err != nil {
		return err
	}
	if seenmark.AreaValidator(seenmark.Area(area)) != nil {
		return wire.E(http.StatusBadRequest, "invalid_request")
	}
	at, err := time.Parse(time.RFC3339Nano, through)
	if err != nil {
		return wire.E(http.StatusBadRequest, "invalid_request")
	}
	if now := s.now(); at.After(now) {
		at = now
	}
	at = at.UTC().Truncate(time.Millisecond)
	// Forward only, without a lock: move the row if it is behind, else create
	// it; a create that loses a race to another device's moves it instead.
	for range 2 {
		n, err := s.DB.SeenMark.Update().Where(seenmark.UserID(userID), seenmark.TeamID(teamID), seenmark.AreaEQ(seenmark.Area(area)),
			seenmark.SeenAtLT(at)).SetSeenAt(at).Save(ctx)
		if err != nil || n > 0 {
			return err
		}
		err = s.DB.SeenMark.Create().SetUserID(userID).SetTeamID(teamID).SetArea(seenmark.Area(area)).SetSeenAt(at).Exec(ctx)
		if !ent.IsConstraintError(err) {
			return err
		}
	}
	return nil
}

// PendingJoinRequests is how many applications wait on teamID's admins.
func (s *Service) PendingJoinRequests(ctx context.Context, teamID string) (int, error) {
	return s.DB.TeamJoinRequest.Query().Where(teamjoinrequest.TeamID(teamID), teamjoinrequest.StatusEQ(teamjoinrequest.StatusPending)).Count(ctx)
}
