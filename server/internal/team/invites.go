package team

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/invite"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/ratewindow"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamjoinrequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// InviteTTL is how long a single-use invitation can be redeemed.
const InviteTTL = 24 * time.Hour

// InviteView never exposes the token. A member sees only invitations they made.
type InviteView struct {
	ID        string  `json:"id"`
	InviterID string  `json:"inviterId"`
	ExpiresAt string  `json:"expiresAt"`
	UsedAt    *string `json:"usedAt"`
}

type CreatedInvite struct {
	InviteView
	Token string `json:"token"`
}

func inviteView(i *ent.Invite) InviteView {
	v := InviteView{ID: i.ID, InviterID: i.InviterID, ExpiresAt: Time(i.ExpiresAt)}
	if i.UsedAt != nil {
		used := Time(*i.UsedAt)
		v.UsedAt = &used
	}
	return v
}

func sha256Hex(s string) string { sum := sha256.Sum256([]byte(s)); return hex.EncodeToString(sum[:]) }

func (s *Service) ListInvites(ctx context.Context, userID, teamID string) ([]InviteView, error) {
	m, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return nil, err
	}
	q := s.DB.Invite.Query().Where(invite.TeamID(teamID))
	if m.Role != membership.RoleAdmin {
		q.Where(invite.InviterID(userID))
	}
	rows, err := q.Order(ent.Desc(invite.FieldCreatedAt), ent.Desc(invite.FieldID)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]InviteView, 0, len(rows))
	for _, r := range rows {
		out = append(out, inviteView(r))
	}
	return out, nil
}

// claimInvite bounds link generation per member and team using conditional
// updates, not a read/count limit that a burst could bypass.
func (s *Service) claimInvite(ctx context.Context, userID, teamID string) error {
	key, now := "invite:"+teamID+":"+userID, s.now()
	if err := s.DB.RateWindow.Create().SetKey(key).SetWindowStart(now).SetCount(0).OnConflictColumns(ratewindow.FieldKey).Ignore().Exec(ctx); err != nil {
		return err
	}
	fresh, err := s.DB.RateWindow.Update().Where(ratewindow.Key(key), ratewindow.WindowStartLTE(now.Add(-time.Hour))).SetCount(1).SetWindowStart(now).Save(ctx)
	if err != nil {
		return err
	}
	if fresh > 0 {
		return nil
	}
	n, err := s.DB.RateWindow.Update().Where(ratewindow.Key(key), ratewindow.CountLT(50)).AddCount(1).Save(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return wire.E(http.StatusTooManyRequests, "invite_rate_limited")
	}
	return nil
}

// Every invitation grants the ability to apply, never team membership.
// Even an admin-issued link can be forwarded to an unintended recipient.
func (s *Service) CreateInvite(ctx context.Context, userID, teamID string) (CreatedInvite, error) {
	_, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return CreatedInvite{}, err
	}
	if err := s.claimInvite(ctx, userID, teamID); err != nil {
		return CreatedInvite{}, err
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return CreatedInvite{}, err
	}
	token := b64.EncodeToString(raw)
	i, err := s.DB.Invite.Create().SetTeamID(teamID).SetInviterID(userID).SetTokenHash(sha256Hex(token)).SetExpiresAt(s.now().Add(InviteTTL)).Save(ctx)
	if err != nil {
		return CreatedInvite{}, err
	}
	return CreatedInvite{InviteView: inviteView(i), Token: token}, nil
}

// Revoking a used member invitation also rejects its still-pending application.
// It never removes an already admitted member.
func (s *Service) RevokeInvite(ctx context.Context, userID, teamID, id string) error {
	m, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return err
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := tx.Invite.Query().Where(invite.ID(id), invite.TeamID(teamID))
	if m.Role != membership.RoleAdmin {
		q.Where(invite.InviterID(userID))
	}
	row, err := q.Only(ctx)
	if ent.IsNotFound(err) {
		return wire.E(http.StatusNotFound, "invite_not_found")
	}
	if err != nil {
		return err
	}
	// Delete first: a concurrent redemption must finish before we reject its application.
	if err := tx.Invite.DeleteOneID(row.ID).Exec(ctx); err != nil {
		return err
	}
	if err := tx.TeamJoinRequest.Update().Where(teamjoinrequest.InviteID(row.ID), teamjoinrequest.TeamID(teamID), teamjoinrequest.StatusEQ(teamjoinrequest.StatusPending)).SetStatus(teamjoinrequest.StatusRejected).SetDecidedBy(userID).SetDecidedAt(s.now()).Exec(ctx); err != nil {
		return err
	}
	return tx.Commit()
}

// RedeemedInvite is an application, never admission. Even an admin-issued
// token needs a separate, explicit review of the actual applicant.
type RedeemedInvite struct {
	TeamID    string `json:"teamId"`
	Status    string `json:"status"`
	RequestID string `json:"requestId"`
}

func activeInviter(ctx context.Context, db *ent.Client, i *ent.Invite) (bool, error) {
	// Historical links were all issued by admins, and keep their original TTL.
	if i.InviterID == "" {
		return true, nil
	}
	return db.Membership.Query().Where(membership.TeamID(i.TeamID), membership.UserID(i.InviterID)).Exist(ctx)
}

func (s *Service) RedeemInvite(ctx context.Context, userID string, in wire.RedeemInvite) (RedeemedInvite, error) {
	fail := func(err error) (RedeemedInvite, error) { return RedeemedInvite{}, err }
	now := s.now()
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return fail(err)
	}
	defer tx.Rollback()
	i, err := tx.Invite.Query().Where(invite.TokenHash(sha256Hex(in.Token))).Only(ctx)
	if ent.IsNotFound(err) || (err == nil && !i.ExpiresAt.After(now)) {
		return fail(wire.E(http.StatusBadRequest, "invite_invalid"))
	}
	if err != nil {
		return fail(err)
	}
	if ok, err := activeInviter(ctx, tx.Client(), i); err != nil || !ok {
		if err == nil {
			err = wire.E(http.StatusBadRequest, "invite_invalid")
		}
		return fail(err)
	}
	if member, err := tx.Membership.Query().Where(membership.UserID(userID), membership.TeamID(i.TeamID)).Exist(ctx); err != nil || member {
		if err == nil {
			err = wire.E(http.StatusConflict, "already_in_team")
		}
		return fail(err)
	}
	request, err := tx.TeamJoinRequest.Query().Where(teamjoinrequest.TeamID(i.TeamID), teamjoinrequest.UserID(userID)).Only(ctx)
	if err != nil && !ent.IsNotFound(err) {
		return fail(err)
	}
	if request != nil && request.Status == teamjoinrequest.StatusPending {
		if i.UsedAt != nil && request.InviteID != i.ID {
			return fail(wire.E(http.StatusConflict, "invite_used"))
		}
		return RedeemedInvite{TeamID: i.TeamID, Status: "pending", RequestID: request.ID}, nil
	}
	claimed, err := tx.Invite.Update().Where(invite.ID(i.ID), invite.UsedAtIsNil(), invite.ExpiresAtGT(now)).SetUsedAt(now).Save(ctx)
	if err != nil {
		return fail(err)
	}
	if claimed == 0 {
		return fail(wire.E(http.StatusConflict, "invite_used"))
	}
	result := RedeemedInvite{TeamID: i.TeamID, Status: "pending"}
	if request == nil {
		request, err = tx.TeamJoinRequest.Create().SetTeamID(i.TeamID).SetUserID(userID).SetInviteID(i.ID).SetInviterID(i.InviterID).SetSubmittedAt(now).Save(ctx)
	} else {
		var n int
		n, err = tx.TeamJoinRequest.Update().Where(teamjoinrequest.ID(request.ID), teamjoinrequest.StatusNEQ(teamjoinrequest.StatusPending)).SetInviteID(i.ID).SetInviterID(i.InviterID).SetSubmittedAt(now).SetStatus(teamjoinrequest.StatusPending).SetDecidedBy("").ClearDecidedAt().Save(ctx)
		if err == nil && n == 0 {
			err = wire.E(http.StatusConflict, "join_request_pending")
		}
	}
	if err != nil {
		return fail(conflict(err, "join_request_pending"))
	}
	result.RequestID = request.ID
	if err := tx.Commit(); err != nil {
		return fail(conflict(err, "join_request_pending"))
	}
	return result, nil
}

// JoinPerson is the public profile needed to review a request, never an email.
type JoinPerson struct {
	ID     string  `json:"id"`
	Name   *string `json:"name"`
	Handle string  `json:"handle"`
	Image  *string `json:"image"`
}

func joinPerson(u *ent.User) JoinPerson {
	handle := ""
	if u.Handle != nil {
		handle = *u.Handle
	}
	return JoinPerson{ID: u.ID, Name: u.Name, Handle: handle, Image: u.Image}
}

type JoinRequestView struct {
	ID             string      `json:"id"`
	TeamID         string      `json:"teamId"`
	TeamName       string      `json:"teamName"`
	Applicant      JoinPerson  `json:"applicant"`
	ApplicantEmail *string     `json:"applicantEmail"`
	Inviter        *JoinPerson `json:"inviter"`
	Status         string      `json:"status"`
	SubmittedAt    string      `json:"submittedAt"`
	DecidedAt      *string     `json:"decidedAt"`
}

// Own requests are outside team membership; team requests require its admin.
func (s *Service) ListJoinRequests(ctx context.Context, userID, teamID string) ([]JoinRequestView, error) {
	q := s.DB.TeamJoinRequest.Query()
	if teamID == "" {
		q.Where(teamjoinrequest.UserID(userID), teamjoinrequest.StatusNEQ(teamjoinrequest.StatusApproved))
	} else {
		if _, err := s.RequireMembership(ctx, userID, teamID, true); err != nil {
			return nil, err
		}
		q.Where(teamjoinrequest.TeamID(teamID), teamjoinrequest.StatusEQ(teamjoinrequest.StatusPending))
	}
	rows, err := q.WithTeam().WithUser().Order(ent.Desc(teamjoinrequest.FieldSubmittedAt), ent.Desc(teamjoinrequest.FieldID)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]JoinRequestView, 0, len(rows))
	for _, r := range rows {
		v := JoinRequestView{ID: r.ID, TeamID: r.TeamID, TeamName: r.Edges.Team.Name, Applicant: joinPerson(r.Edges.User), ApplicantEmail: r.Edges.User.Email, Status: string(r.Status), SubmittedAt: Time(r.SubmittedAt)}
		if r.DecidedAt != nil {
			t := Time(*r.DecidedAt)
			v.DecidedAt = &t
		}
		inviter, err := s.DB.User.Get(ctx, r.InviterID)
		if err != nil && !ent.IsNotFound(err) {
			return nil, err
		}
		if inviter != nil {
			p := joinPerson(inviter)
			v.Inviter = &p
		}
		out = append(out, v)
	}
	return out, nil
}

// CancelJoinRequest removes only the applicant's still-pending request. Its
// single-use invitation stays spent; applying again requires a fresh link.
// The conditional delete races approval on the same row, so only one can win.
func (s *Service) CancelJoinRequest(ctx context.Context, userID, id string) error {
	r, err := s.DB.TeamJoinRequest.Query().Where(teamjoinrequest.ID(id), teamjoinrequest.UserID(userID)).Only(ctx)
	if ent.IsNotFound(err) {
		return wire.E(http.StatusNotFound, "join_request_not_found")
	}
	if err != nil {
		return err
	}
	n, err := s.DB.TeamJoinRequest.Delete().Where(teamjoinrequest.ID(r.ID), teamjoinrequest.UserID(userID), teamjoinrequest.StatusEQ(teamjoinrequest.StatusPending)).Exec(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return wire.E(http.StatusConflict, "join_request_decided")
	}
	return nil
}

// DecideJoinRequest conditionally spends the pending state and admits a member
// in that same transaction. No joining hook or access runs before approval.
func (s *Service) DecideJoinRequest(ctx context.Context, userID, teamID, id, decision string) error {
	if decision != "approve" && decision != "reject" {
		return wire.E(http.StatusBadRequest, "invalid_request")
	}
	if _, err := s.RequireMembership(ctx, userID, teamID, true); err != nil {
		return err
	}
	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	admin, err := tx.Membership.Query().Where(membership.UserID(userID), membership.TeamID(teamID), membership.RoleEQ(membership.RoleAdmin)).Exist(ctx)
	if err != nil {
		return err
	}
	if !admin {
		return wire.E(http.StatusForbidden, wire.AdminRequired)
	}
	r, err := tx.TeamJoinRequest.Query().Where(teamjoinrequest.ID(id), teamjoinrequest.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) {
		return wire.E(http.StatusNotFound, "join_request_not_found")
	}
	if err != nil {
		return err
	}
	status := teamjoinrequest.StatusRejected
	if decision == "approve" {
		i, err := tx.Invite.Query().Where(invite.ID(r.InviteID), invite.TeamID(teamID)).Only(ctx)
		if ent.IsNotFound(err) {
			return wire.E(http.StatusBadRequest, "invite_invalid")
		}
		if err != nil {
			return err
		}
		if ok, err := activeInviter(ctx, tx.Client(), i); err != nil || !ok {
			if err == nil {
				err = wire.E(http.StatusBadRequest, "invite_invalid")
			}
			return err
		}
		status = teamjoinrequest.StatusApproved
	}
	n, err := tx.TeamJoinRequest.Update().Where(teamjoinrequest.ID(id), teamjoinrequest.TeamID(teamID), teamjoinrequest.StatusEQ(teamjoinrequest.StatusPending)).SetStatus(status).SetDecidedBy(userID).SetDecidedAt(s.now()).Save(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return wire.E(http.StatusConflict, "join_request_decided")
	}
	if decision == "approve" {
		exists, err := tx.Membership.Query().Where(membership.UserID(r.UserID), membership.TeamID(teamID)).Exist(ctx)
		if err != nil {
			return err
		}
		if !exists {
			if err := tx.Membership.Create().SetUserID(r.UserID).SetTeamID(teamID).SetRole(membership.RoleMember).Exec(ctx); err != nil {
				return conflict(err, "already_in_team")
			}
			if err := s.changed(ctx, tx.Client(), edition.TeamChange{Kind: edition.MemberJoined, TeamID: teamID, UserID: r.UserID, ActorID: userID}); err != nil {
				return err
			}
		}
	}
	return tx.Commit()
}
