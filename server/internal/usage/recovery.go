package usage

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/edition"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/budgetreservation"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/usagerequest"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// ResolveFunding is the operator's last-resort recovery for a funded request
// whose process disappeared before even a local estimate could be retained.
// Ordinary interrupted and missing supplier reports settle automatically in
// Finish; this method never belongs to the team API.
func (s *Service) ResolveFunding(ctx context.Context, owner, teamID, actorID, requestID, reason string, tokens Tokens) error {
	if owner == "" || s.Funding[owner] == nil {
		return wire.E(503, "funding_unavailable")
	}
	reason = strings.TrimSpace(reason)
	var issues wire.Issues
	if utf8.RuneCountInString(reason) < 8 || utf8.RuneCountInString(reason) > 500 {
		issues.Add("A reason between 8 and 500 characters", "reason")
	}
	if !tokens.Valid() {
		issues.Add("Nonnegative, disjoint Token counts", "tokens")
	}
	if err := issues.Err(); err != nil {
		return err
	}

	tx, err := s.DB.Tx(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	db := tx.Client()
	if err := lockTeam(ctx, db, teamID); err != nil {
		return err
	}
	current, err := db.UsageRequest.Query().Where(usagerequest.ID(requestID), usagerequest.TeamID(teamID)).Only(ctx)
	if ent.IsNotFound(err) {
		return wire.E(http.StatusNotFound, "usage_not_found")
	}
	if err != nil {
		return err
	}
	if current.Meter != "" {
		return errMeterOwned
	}
	if current.RouteOwner != owner {
		return wire.E(http.StatusForbidden, "usage_funding_resolution_required")
	}
	if current.State == usagerequest.StateRunning {
		return wire.E(http.StatusConflict, "usage_still_running")
	}
	if current.State != usagerequest.StatePending {
		return wire.E(http.StatusConflict, "usage_already_resolved")
	}
	if current.RateID == "" {
		return errors.New("funded request lacks its admitted rate snapshot")
	}
	var rates Rates
	if json.Unmarshal(current.Rates, &rates) != nil {
		return errors.New("invalid stored rate snapshot")
	}
	amount, err := rates.Cost(tokens)
	if err != nil {
		return wire.E(http.StatusBadRequest, "budget_amount_too_large")
	}
	if err := Participate(db, teamID, owner, func(tx edition.SQLExecutor) error {
		return s.Funding[owner].Settle(ctx, tx, edition.FundingSettlement{RequestID: current.ID, TeamID: teamID, Units: amount, Tokens: tokens, Estimated: true, ActorID: actorID, Reason: reason})
	}); err != nil {
		return err
	}
	reservations, err := db.BudgetReservation.Query().Where(budgetreservation.RequestID(current.ID), budgetreservation.Settled(false)).All(ctx)
	if err != nil {
		return err
	}
	for _, held := range reservations {
		if err := settleWindow(ctx, db, current, held, tokens, &amount, s.now()); err != nil {
			return err
		}
	}
	data, _ := json.Marshal(map[string]any{"before": current, "resolution": map[string]any{"reason": reason, "tokens": tokens}})
	if err := db.BudgetEvent.Create().SetTeamID(teamID).SetRequestID(current.ID).SetActorID(actorID).
		SetKind("resolve").SetActionKey("resolution:" + current.ID).SetData(data).Exec(ctx); err != nil {
		return err
	}
	if err := db.UsageRequest.UpdateOneID(current.ID).SetState(usagerequest.StateEstimated).SetPointUnits(amount).
		SetInputTokens(tokens.Input).SetCacheReadTokens(tokens.CacheRead).SetCacheWriteTokens(tokens.CacheWrite).
		SetOutputTokens(tokens.Output).SetReasoningTokens(tokens.Reasoning).SetFinishedAt(s.now()).SetErrorCode("usage_manually_resolved").Exec(ctx); err != nil {
		return err
	}
	return tx.Commit()
}
