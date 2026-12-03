package team

import (
	"bytes"
	"context"
	"net/http"
	"regexp"
	"strings"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/predicate"
	enteam "github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/team"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/ids"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// A team's icon (docs/adr/0086-a-team-has-an-icon.md) is one of the clients'
// backgrounds under its initials, `tw:{id}`, or a picture its admin uploaded,
// kept as an account's avatar is (ADR 0085): its bytes under avatars/{id},
// served at AvatarPath and the id. Nil is the background a client picks from
// the team's id. Only the team's admin changes it.

// IconArtPrefix is how teams.icon names one of the clients' backgrounds.
const IconArtPrefix = "tw:"

// iconArt is a background's id, as @dsh-teamwork/shared's TEAM_ICON_ID: a
// client draws one it does not know as the background the team's id picks.
var iconArt = regexp.MustCompile(`^tw:[a-z][a-z0-9-]{0,39}$`)

// SetTeamName is the admin renaming the team. The name is only a label:
// members, DSH and every link find the team by its id, so nothing else moves.
func (s *Service) SetTeamName(ctx context.Context, userID, teamID, name string) (View, error) {
	m, err := s.RequireMembership(ctx, userID, teamID, true)
	if err != nil {
		return View{}, err
	}
	if err := s.DB.Team.UpdateOneID(m.TeamID).SetName(name).Exec(ctx); err != nil {
		return View{}, err
	}
	return s.TeamOf(ctx, userID, teamID)
}

// SetTeamIcon is the admin choosing a background, or with nil the one the
// team's id picks. A picture it replaces is deleted.
func (s *Service) SetTeamIcon(ctx context.Context, userID, teamID string, icon *string) (View, error) {
	if icon != nil && !iconArt.MatchString(*icon) {
		return View{}, wire.E(http.StatusBadRequest, wire.IconInvalid)
	}
	if err := s.replaceIcon(ctx, userID, teamID, icon); err != nil {
		return View{}, err
	}
	return s.TeamOf(ctx, userID, teamID)
}

// SetTeamPicture stores b as the team's icon, a PNG, JPEG or WebP of at most
// AvatarMaxBytes, which the console crops to a square.
func (s *Service) SetTeamPicture(ctx context.Context, userID, teamID string, b []byte) (View, error) {
	if s.Objects == nil {
		return View{}, errNoStorage
	}
	if len(b) > AvatarMaxBytes {
		return View{}, wire.E(http.StatusRequestEntityTooLarge, wire.PayloadTooLarge)
	}
	if AvatarType(b) == "" {
		return View{}, wire.E(http.StatusBadRequest, wire.AvatarInvalid)
	}
	// The admin is checked before any byte is stored.
	if _, err := s.RequireMembership(ctx, userID, teamID, true); err != nil {
		return View{}, err
	}
	id := ids.New()
	if err := s.Objects.PutAvatar(ctx, id, bytes.NewReader(b), int64(len(b))); err != nil {
		return View{}, err
	}
	picture := AvatarPath + id
	if err := s.replaceIcon(ctx, userID, teamID, &picture); err != nil {
		s.forgetAvatar(ctx, &picture)
		return View{}, err
	}
	return s.TeamOf(ctx, userID, teamID)
}

// replaceIcon sets teams.icon over the value it read, so of two changes at
// once only one lands, then deletes the picture it replaced. Losing that race
// is no error: the other change stands, and a picture the caller brought is
// deleted here, since nothing names it.
func (s *Service) replaceIcon(ctx context.Context, userID, teamID string, icon *string) error {
	m, err := s.RequireMembership(ctx, userID, teamID, true)
	if err != nil {
		return err
	}
	t, err := s.DB.Team.Get(ctx, m.TeamID)
	if err != nil {
		return err
	}
	if samePointer(t.Icon, icon) {
		return nil
	}
	u := s.DB.Team.Update().Where(enteam.ID(t.ID), sameIcon(t.Icon))
	if icon == nil {
		u.ClearIcon()
	} else {
		u.SetIcon(*icon)
	}
	n, err := u.Save(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		if icon != nil && strings.HasPrefix(*icon, AvatarPath) {
			s.forgetAvatar(ctx, icon)
		}
		return nil
	}
	s.forgetAvatar(ctx, t.Icon)
	return nil
}

func sameIcon(icon *string) predicate.Team {
	if icon == nil {
		return enteam.IconIsNil()
	}
	return enteam.Icon(*icon)
}

func samePointer(a, b *string) bool {
	return (a == nil && b == nil) || (a != nil && b != nil && *a == *b)
}
