package httpapi_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/teamjoinrequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestApplicantsCancelOnlyTheirOwnPendingRequests(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, member, _, _, _, _, _ := loopTeam(t, e)
		applicant, applicantID := e.person("cancel@x.io")
		stranger, _ := e.person("stranger@x.io")
		base := "/api/teams/" + teamID
		link := must(t, member.post(base+"/invites", nil), 201)
		applied := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": link["token"].(string)}), 200)
		id := applied["requestId"].(string)
		path := "/api/team-join-requests/" + id
		for _, person := range []*browser{stranger, admin, member} {
			refused(t, "cannot cancel another person's request", person.send("DELETE", path, nil), 404, "join_request_not_found")
		}
		must(t, applicant.send("DELETE", path, nil), 204)
		if len(jsonArray(t, applicant.get("/api/team-join-requests"))) != 0 || len(jsonArray(t, admin.get(base+"/join-requests"))) != 0 {
			t.Fatal("cancelled request remains visible")
		}
		refused(t, "cancelled request cannot be approved", admin.post(base+"/join-requests/"+id+"/approve", nil), 404, "join_request_not_found")
		refused(t, "cancellation does not restore a single-use invitation", applicant.post("/api/invites/redeem", map[string]string{"token": link["token"].(string)}), 409, "invite_used")
		if d.Client.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(applicantID)).ExistX(t.Context()) {
			t.Fatal("cancellation granted membership")
		}
		fresh := must(t, member.post(base+"/invites", nil), 201)
		again := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": fresh["token"].(string)}), 200)
		newID := again["requestId"].(string)
		must(t, admin.post(base+"/join-requests/"+newID+"/approve", nil), 204)
		refused(t, "approved requests cannot be cancelled", applicant.send("DELETE", "/api/team-join-requests/"+newID, nil), 409, "join_request_decided")
		must(t, applicant.get(base), 200)
		rejectedLink := must(t, member.post(base+"/invites", nil), 201)
		rejected := must(t, stranger.post("/api/invites/redeem", map[string]string{"token": rejectedLink["token"].(string)}), 200)
		rejectedID := rejected["requestId"].(string)
		must(t, admin.post(base+"/join-requests/"+rejectedID+"/reject", nil), 204)
		refused(t, "rejected requests cannot be cancelled", stranger.send("DELETE", "/api/team-join-requests/"+rejectedID, nil), 409, "join_request_decided")
	})
}

func TestApplicantCancellationRacesApproval(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, member, _, _, _, _, _ := loopTeam(t, e)
		applicant, userID := e.person("race-cancel@x.io")
		base := "/api/teams/" + teamID
		link := must(t, member.post(base+"/invites", nil), 201)
		applied := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": link["token"].(string)}), 200)
		id := applied["requestId"].(string)
		var cancel, approve response
		var wg sync.WaitGroup
		wg.Add(2)
		go func() { defer wg.Done(); cancel = applicant.send("DELETE", "/api/team-join-requests/"+id, nil) }()
		go func() { defer wg.Done(); approve = admin.post(base+"/join-requests/"+id+"/approve", nil) }()
		wg.Wait()
		if (cancel.status == 204) == (approve.status == 204) {
			t.Fatalf("expected exactly one winner: cancel=%d approve=%d", cancel.status, approve.status)
		}
		for _, res := range []response{cancel, approve} {
			if res.status != 204 && res.status != 404 && res.status != 409 {
				t.Fatalf("unexpected race response: %d %s", res.status, res.body)
			}
		}
		joined := d.Client.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(userID)).ExistX(t.Context())
		if joined != (approve.status == 204) {
			t.Fatal("membership does not match approval winner")
		}
	})
}

func TestInvitationsAlwaysWaitForTheTeamsAdmin(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, member, _, _, memberID, _, _ := loopTeam(t, e)
		applicant, applicantID := e.person("new@x.io")
		stranger, _ := e.person("outside@x.io")
		base := "/api/teams/" + teamID
		invite := must(t, member.post(base+"/invites", nil), 201)
		if invite["inviterId"] != memberID {
			t.Fatalf("member invitation %v", invite)
		}
		token := invite["token"].(string)
		joined := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		if joined["status"] != "pending" || joined["teamId"] != teamID || joined["requestId"] == nil {
			t.Fatalf("application %v", joined)
		}
		id := joined["requestId"].(string)
		refused(t, "pending cannot read team", applicant.get(base), 404, "team_not_found")
		refused(t, "pending cannot read resources", applicant.get(base+"/configs"), 404, "team_not_found")
		if d.Client.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(applicantID)).ExistX(context.Background()) {
			t.Fatal("pending application granted membership")
		}
		if got := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": token}), 200); got["requestId"] != id {
			t.Fatalf("repeat application %v", got)
		}
		refused(t, "spent member invitation", stranger.post("/api/invites/redeem", map[string]string{"token": token}), 409, "invite_used")
		refused(t, "inviter cannot review", member.get(base+"/join-requests"), 403, "admin_required")
		refused(t, "inviter cannot approve", member.post(base+"/join-requests/"+id+"/approve", nil), 403, "admin_required")
		refused(t, "applicant cannot approve", applicant.post(base+"/join-requests/"+id+"/approve", nil), 404, "team_not_found")
		rows := jsonArray(t, admin.get(base+"/join-requests"))
		if len(rows) != 1 || rows[0].(map[string]any)["id"] != id || rows[0].(map[string]any)["applicantEmail"] != "new@x.io" {
			t.Fatalf("review list %v", rows)
		}
		if strings.Contains(string(admin.get(base+"/join-requests").body), token) || strings.Contains(string(admin.get(base+"/join-requests").body), "a@x.io") {
			t.Fatal("review leaked token or inviter email")
		}
		if got := jsonArray(t, stranger.get("/api/team-join-requests")); len(got) != 0 {
			t.Fatalf("other applicant sees %v", got)
		}
		must(t, admin.post(base+"/join-requests/"+id+"/reject", nil), 204)
		refused(t, "rejected cannot join", applicant.get(base), 404, "team_not_found")
		own := jsonArray(t, applicant.get("/api/team-join-requests"))
		if len(own) != 1 || own[0].(map[string]any)["status"] != "rejected" {
			t.Fatalf("rejection %v", own)
		}
		fresh := must(t, member.post(base+"/invites", nil), 201)
		again := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": fresh["token"].(string)}), 200)
		if again["requestId"] != id {
			t.Fatalf("duplicate application %v", again)
		}
		must(t, admin.post(base+"/join-requests/"+id+"/approve", nil), 204)
		must(t, applicant.get(base), 200)
		if got := jsonArray(t, applicant.get("/api/team-join-requests")); len(got) != 0 {
			t.Fatalf("approved remains pending %v", got)
		}
		refused(t, "already decided", admin.post(base+"/join-requests/"+id+"/approve", nil), 409, "join_request_decided")
		// Members list only their own links, even after they were used.
		for _, v := range jsonArray(t, member.get(base+"/invites")) {
			if v.(map[string]any)["inviterId"] != memberID {
				t.Fatal("another member's invitation was listed")
			}
		}
		adminLink := must(t, admin.post(base+"/invites", nil), 201)
		refused(t, "cannot revoke admin link", member.send("DELETE", base+"/invites/"+adminLink["id"].(string), nil), 404, "invite_not_found")
		applied := must(t, stranger.post("/api/invites/redeem", map[string]string{"token": adminLink["token"].(string)}), 200)
		if applied["status"] != "pending" || applied["requestId"] == nil {
			t.Fatalf("admin invitation bypassed review: %v", applied)
		}
		refused(t, "admin invitation still needs review", stranger.get(base), 404, "team_not_found")
		must(t, admin.post(base+"/join-requests/"+applied["requestId"].(string)+"/approve", nil), 204)
		must(t, stranger.get(base), 200)
	})
}

func TestMemberInvitationRevocationAndRemovalCannotGrantAccess(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, member, _, _, memberID, _, _ := loopTeam(t, e)
		applicant, _ := e.person("new@x.io")
		base := "/api/teams/" + teamID
		link := must(t, member.post(base+"/invites", nil), 201)
		r := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": link["token"].(string)}), 200)
		id := r["requestId"].(string)
		must(t, member.send("DELETE", base+"/invites/"+link["id"].(string), nil), 204)
		refused(t, "revoked approval", admin.post(base+"/join-requests/"+id+"/approve", nil), 400, "invite_invalid")
		own := jsonArray(t, applicant.get("/api/team-join-requests"))
		if own[0].(map[string]any)["status"] != "rejected" {
			t.Fatalf("revoked application %v", own)
		}
		link = must(t, member.post(base+"/invites", nil), 201)
		must(t, applicant.post("/api/invites/redeem", map[string]string{"token": link["token"].(string)}), 200)
		must(t, admin.send("DELETE", base+"/members/"+memberID, nil), 204)
		refused(t, "removed inviter cannot create", member.post(base+"/invites", nil), 404, "team_not_found")
		refused(t, "removed inviter cannot sponsor", admin.post(base+"/join-requests/"+id+"/approve", nil), 400, "invite_invalid")
		refused(t, "removed inviter's link", applicant.post("/api/invites/redeem", map[string]string{"token": link["token"].(string)}), 400, "invite_invalid")
		refused(t, "still no membership", applicant.get(base), 404, "team_not_found")
	})
}

func TestMemberInvitationAndReviewRacesHaveOneWinner(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, member, _, _, _, _, _ := loopTeam(t, e)
		a, aID := e.person("new-a@x.io")
		b, _ := e.person("new-b@x.io")
		base := "/api/teams/" + teamID
		link := must(t, member.post(base+"/invites", nil), 201)
		var wg sync.WaitGroup
		out := make([]response, 2)
		people := []*browser{a, b}
		wg.Add(2)
		for i := range people {
			go func() {
				defer wg.Done()
				out[i] = people[i].post("/api/invites/redeem", map[string]string{"token": link["token"].(string)})
			}()
		}
		wg.Wait()
		winner := -1
		var id string
		for i, r := range out {
			if r.status == 200 {
				if winner != -1 {
					t.Fatal("one link admitted two applications")
				}
				winner = i
				id = must(t, r, 200)["requestId"].(string)
			} else {
				refused(t, "losing redemption", r, 409, "invite_used")
			}
		}
		if winner < 0 {
			t.Fatal("neither application won")
		}
		wg.Add(2)
		for i, decision := range []string{"approve", "reject"} {
			go func() { defer wg.Done(); out[i] = admin.post(base+"/join-requests/"+id+"/"+decision, nil) }()
		}
		wg.Wait()
		wins := 0
		for _, r := range out {
			if r.status == 204 {
				wins++
			} else {
				refused(t, "losing review", r, 409, "join_request_decided")
			}
		}
		if wins != 1 {
			t.Fatalf("%d reviews won", wins)
		}
		if winner == 0 {
			exists := d.Client.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(aID)).ExistX(context.Background())
			if exists != (out[0].status == 204) {
				t.Fatal("membership did not follow the winning decision")
			}
		}
	})
}

func TestMemberInvitationCreationIsRateLimited(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, _, member, _, _, memberID, _, _ := loopTeam(t, e)
		d.Client.RateWindow.Create().SetKey("invite:" + teamID + ":" + memberID).SetCount(50).SetWindowStart(time.Now().UTC()).OnConflictColumns("key").UpdateNewValues().ExecX(context.Background())
		refused(t, "too many links", member.post("/api/teams/"+teamID+"/invites", nil), 429, "invite_rate_limited")
	})
}

func TestInvitationApprovalUsesTheCurrentAdminAndRollsBackJoiningFailures(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, next, _, _, nextID, _, _ := loopTeam(t, e)
		applicant, applicantID := e.person("applicant@x.io")
		outsider, _ := e.person("other-admin@x.io")
		newTeam(t, outsider, "Other team")
		base := "/api/teams/" + teamID
		_, token := invite(t, admin, teamID)
		applied := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		id := applied["requestId"].(string)
		must(t, admin.post(base+"/members/"+nextID+"/admin", nil), 204)
		refused(t, "old admin cannot approve", admin.post(base+"/join-requests/"+id+"/approve", nil), 403, "admin_required")
		refused(t, "another team's admin cannot approve", outsider.post(base+"/join-requests/"+id+"/approve", nil), 404, "team_not_found")
		e.loops.Team.Changed = func(context.Context, *ent.Client, edition.TeamChange) error { return errors.New("joining hook failed") }
		refused(t, "joining failure", next.post(base+"/join-requests/"+id+"/approve", nil), 500, "internal_error")
		if d.Client.Membership.Query().Where(membership.TeamID(teamID), membership.UserID(applicantID)).ExistX(t.Context()) {
			t.Fatal("failed joining hook left membership")
		}
		if row := d.Client.TeamJoinRequest.GetX(t.Context(), id); row.Status != teamjoinrequest.StatusPending {
			t.Fatal("failed approval consumed pending state")
		}
		e.loops.Team.Changed = nil
		must(t, next.post(base+"/join-requests/"+id+"/approve", nil), 204)
		must(t, applicant.get(base), 200)
	})
}

func TestInvitationRevocationFencesAnApplicationInFlight(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		teamID, admin, member, _, _, _, _, _ := loopTeam(t, e)
		applicant, applicantID := e.person("applicant@x.io")
		base := "/api/teams/" + teamID
		link := must(t, member.post(base+"/invites", nil), 201)
		var wg sync.WaitGroup
		var applied, revoked response
		wg.Add(2)
		go func() {
			defer wg.Done()
			applied = applicant.post("/api/invites/redeem", map[string]string{"token": link["token"].(string)})
		}()
		go func() { defer wg.Done(); revoked = member.send("DELETE", base+"/invites/"+link["id"].(string), nil) }()
		wg.Wait()
		must(t, revoked, 204)
		if applied.status != 200 && applied.status != 400 && applied.status != 409 {
			t.Fatalf("unexpected racing application %d %s", applied.status, applied.body)
		}
		if d.Client.TeamJoinRequest.Query().Where(teamjoinrequest.TeamID(teamID), teamjoinrequest.UserID(applicantID), teamjoinrequest.StatusEQ(teamjoinrequest.StatusPending)).ExistX(t.Context()) {
			t.Fatal("revocation left an application stranded as pending")
		}
		refused(t, "revocation cannot grant access", applicant.get(base), 404, "team_not_found")
		if len(jsonArray(t, admin.get(base+"/join-requests"))) != 0 {
			t.Fatal("revoked application stayed in review queue")
		}
	})
}

func TestHistoricalInvitationAlsoRequiresIdentityReview(t *testing.T) {
	testdb.Each(t, func(t *testing.T, d *testdb.DB) {
		e := start(t, d, options{})
		admin := e.admin("admin@x.io")
		teamID := newTeam(t, admin, "Historical invitation")
		applicant, _ := e.person("applicant@x.io")
		token := strings.Repeat("legacy", 7)
		sum := sha256.Sum256([]byte(token))
		d.Client.Invite.Create().SetTeamID(teamID).SetTokenHash(hex.EncodeToString(sum[:])).SetExpiresAt(time.Now().UTC().Add(time.Hour)).ExecX(t.Context())
		applied := must(t, applicant.post("/api/invites/redeem", map[string]string{"token": token}), 200)
		if applied["status"] != "pending" {
			t.Fatal("historical link bypassed review")
		}
		refused(t, "historical link grants no access", applicant.get("/api/teams/"+teamID), 404, "team_not_found")
		must(t, admin.post("/api/teams/"+teamID+"/join-requests/"+applied["requestId"].(string)+"/approve", nil), 204)
		must(t, applicant.get("/api/teams/"+teamID), 200)
	})
}
