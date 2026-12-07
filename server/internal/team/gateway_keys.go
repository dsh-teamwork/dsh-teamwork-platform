package team

import (
	"context"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/gatewaykey"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/membership"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// MaxGatewayKeys is how many unexpired keys one member may hold in one team.
const MaxGatewayKeys = 20

// gatewayKeyTouch is how often a key's last use is written at most.
const gatewayKeyTouch = time.Minute

// GatewayKey is a gateway key as the API shows it: never its secret.
type GatewayKey struct {
	ID        string  `json:"id"`
	UserID    string  `json:"userId"`
	Name      string  `json:"name"`
	CreatedAt string  `json:"createdAt"`
	ExpiresAt string  `json:"expiresAt"`
	UsedAt    *string `json:"usedAt"`
}

// CreatedGatewayKey is the one answer that carries the secret.
type CreatedGatewayKey struct {
	GatewayKey
	Secret string `json:"secret"`
}

func gatewayKeyOut(k *ent.GatewayKey) GatewayKey {
	out := GatewayKey{ID: k.ID, UserID: k.UserID, Name: k.Name, CreatedAt: Time(k.CreatedAt)}
	if k.ExpiresAt != nil {
		out.ExpiresAt = Time(*k.ExpiresAt)
	}
	if k.UsedAt != nil {
		used := Time(*k.UsedAt)
		out.UsedAt = &used
	}
	return out
}

// CreateGatewayKey makes a key for the caller in a team they are in
// (docs/adr/0094-gateway-keys.md). Its secret is in this answer and nowhere
// else.
func (s *Service) CreateGatewayKey(ctx context.Context, userID, teamID string, in wire.CreateGatewayKey) (CreatedGatewayKey, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, false); err != nil {
		return CreatedGatewayKey{}, err
	}
	now := s.now()
	live, err := s.DB.GatewayKey.Query().Where(gatewaykey.TeamID(teamID), gatewaykey.UserID(userID), gatewaykey.ExpiresAtGT(now)).Count(ctx)
	if err != nil {
		return CreatedGatewayKey{}, err
	}
	if live >= MaxGatewayKeys {
		return CreatedGatewayKey{}, wire.E(http.StatusConflict, wire.GatewayKeyLimit)
	}
	secret, err := auth.NewGatewayKey()
	if err != nil {
		return CreatedGatewayKey{}, err
	}
	k, err := s.DB.GatewayKey.Create().SetTeamID(teamID).SetUserID(userID).SetName(in.Name).
		SetSecretHash(s.Auth.GatewayKeyHash(secret)).SetExpiresAt(now.Add(time.Duration(in.ExpiresInDays) * 24 * time.Hour)).Save(ctx)
	if err != nil {
		return CreatedGatewayKey{}, err
	}
	return CreatedGatewayKey{GatewayKey: gatewayKeyOut(k), Secret: secret}, nil
}

// ListGatewayKeys is the caller's own keys in a team, newest first; with all,
// an admin's view of every member's.
func (s *Service) ListGatewayKeys(ctx context.Context, userID, teamID string, all bool) ([]GatewayKey, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, all); err != nil {
		return nil, err
	}
	q := s.DB.GatewayKey.Query().Where(gatewaykey.TeamID(teamID))
	if !all {
		q = q.Where(gatewaykey.UserID(userID))
	}
	keys, err := q.Order(ent.Desc(gatewaykey.FieldCreatedAt), ent.Desc(gatewaykey.FieldID)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]GatewayKey, 0, len(keys))
	for _, k := range keys {
		out = append(out, gatewayKeyOut(k))
	}
	return out, nil
}

// DeleteGatewayKey revokes a key: its own member's, or any in the team for an
// admin. Its usage rows keep its id and name.
func (s *Service) DeleteGatewayKey(ctx context.Context, userID, teamID, keyID string) error {
	m, err := s.RequireMembership(ctx, userID, teamID, false)
	if err != nil {
		return err
	}
	q := s.DB.GatewayKey.Delete().Where(gatewaykey.ID(keyID), gatewaykey.TeamID(teamID))
	if m.Role != membership.RoleAdmin {
		q = q.Where(gatewaykey.UserID(userID))
	}
	n, err := q.Exec(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return wire.E(http.StatusNotFound, wire.GatewayKeyNotFound)
	}
	return nil
}

// OpenGatewayKey is the key a Bearer names for a call to teamID's gateway,
// or nil: unknown, expired, of another team, or its member no longer in the
// team. A use moves its last-used time on, at most once a minute.
func (s *Service) OpenGatewayKey(ctx context.Context, teamID, secret string) (*ent.GatewayKey, error) {
	if !auth.IsGatewayKey(secret) {
		return nil, nil
	}
	k, err := s.DB.GatewayKey.Query().Where(gatewaykey.SecretHash(s.Auth.GatewayKeyHash(secret))).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	now := s.now()
	if k.TeamID != teamID || k.ExpiresAt == nil || !now.Before(*k.ExpiresAt) {
		return nil, nil
	}
	in, err := s.DB.Membership.Query().Where(membership.UserID(k.UserID), membership.TeamID(teamID)).Exist(ctx)
	if err != nil || !in {
		return nil, err
	}
	if k.UsedAt == nil || now.Sub(*k.UsedAt) >= gatewayKeyTouch {
		if err := s.DB.GatewayKey.UpdateOneID(k.ID).SetUsedAt(now).Exec(ctx); err != nil && !ent.IsNotFound(err) {
			return nil, err
		}
	}
	return k, nil
}
