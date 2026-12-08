package team

import (
	"context"
	"net/http"
	"time"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/auth"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/gatewaykey"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// MaxGatewayKeys is how many unexpired keys one team may hold.
const MaxGatewayKeys = 50

// gatewayKeyTouch is how often a key's last use is written at most.
const gatewayKeyTouch = time.Minute

// expiredKeyShown is how long an expired key stays listed, marked expired,
// before the next key made in its team removes it.
const expiredKeyShown = 7 * 24 * time.Hour

// GatewayKey is a gateway key as the API shows it: never its secret.
type GatewayKey struct {
	ID        string  `json:"id"`
	CreatedBy string  `json:"createdBy"`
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
	out := GatewayKey{ID: k.ID, CreatedBy: k.CreatedBy, Name: k.Name, CreatedAt: Time(k.CreatedAt)}
	if k.ExpiresAt != nil {
		out.ExpiresAt = Time(*k.ExpiresAt)
	}
	if k.UsedAt != nil {
		used := Time(*k.UsedAt)
		out.UsedAt = &used
	}
	return out
}

// CreateGatewayKey is an admin making one of the team's keys
// (docs/adr/0101-gateway-keys-belong-to-the-team.md). Its secret is in this
// answer and nowhere else.
func (s *Service) CreateGatewayKey(ctx context.Context, userID, teamID string, in wire.CreateGatewayKey) (CreatedGatewayKey, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, true); err != nil {
		return CreatedGatewayKey{}, err
	}
	now := s.now()
	if _, err := s.DB.GatewayKey.Delete().Where(gatewaykey.TeamID(teamID), gatewaykey.ExpiresAtLT(now.Add(-expiredKeyShown))).Exec(ctx); err != nil {
		return CreatedGatewayKey{}, err
	}
	secret, err := auth.NewGatewayKey()
	if err != nil {
		return CreatedGatewayKey{}, err
	}
	k, err := s.DB.GatewayKey.Create().SetTeamID(teamID).SetCreatedBy(userID).SetName(in.Name).
		SetSecretHash(s.Auth.GatewayKeyHash(secret)).SetExpiresAt(now.Add(time.Duration(in.ExpiresInDays) * 24 * time.Hour)).Save(ctx)
	if err != nil {
		return CreatedGatewayKey{}, err
	}
	// The limit holds without a lock: the new key counts itself with every
	// other live one, so of two racing past it, each sees the other and the
	// one over the limit takes itself back.
	ahead, err := s.DB.GatewayKey.Query().Where(gatewaykey.TeamID(teamID), gatewaykey.ExpiresAtGT(now),
		gatewaykey.Or(gatewaykey.CreatedAtLT(k.CreatedAt), gatewaykey.And(gatewaykey.CreatedAtEQ(k.CreatedAt), gatewaykey.IDLT(k.ID)))).Count(ctx)
	if err != nil {
		return CreatedGatewayKey{}, err
	}
	if ahead >= MaxGatewayKeys {
		if err := s.DB.GatewayKey.DeleteOneID(k.ID).Exec(ctx); err != nil {
			return CreatedGatewayKey{}, err
		}
		return CreatedGatewayKey{}, wire.E(http.StatusConflict, wire.GatewayKeyLimit)
	}
	return CreatedGatewayKey{GatewayKey: gatewayKeyOut(k), Secret: secret}, nil
}

// ListGatewayKeys is the team's keys, newest first, for its admins.
func (s *Service) ListGatewayKeys(ctx context.Context, userID, teamID string) ([]GatewayKey, error) {
	if _, err := s.RequireMembership(ctx, userID, teamID, true); err != nil {
		return nil, err
	}
	keys, err := s.DB.GatewayKey.Query().Where(gatewaykey.TeamID(teamID)).
		Order(ent.Desc(gatewaykey.FieldCreatedAt), ent.Desc(gatewaykey.FieldID)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]GatewayKey, 0, len(keys))
	for _, k := range keys {
		out = append(out, gatewayKeyOut(k))
	}
	return out, nil
}

// GatewayKeyExists is whether a key is the team's, for a budget naming it.
func (s *Service) GatewayKeyExists(ctx context.Context, teamID, keyID string) (bool, error) {
	return s.DB.GatewayKey.Query().Where(gatewaykey.ID(keyID), gatewaykey.TeamID(teamID)).Exist(ctx)
}

// DeleteGatewayKey is an admin revoking one of the team's keys. Its usage
// rows keep its id.
func (s *Service) DeleteGatewayKey(ctx context.Context, userID, teamID, keyID string) error {
	if _, err := s.RequireMembership(ctx, userID, teamID, true); err != nil {
		return err
	}
	n, err := s.DB.GatewayKey.Delete().Where(gatewaykey.ID(keyID), gatewaykey.TeamID(teamID)).Exec(ctx)
	if err != nil {
		return err
	}
	if n == 0 {
		return wire.E(http.StatusNotFound, wire.GatewayKeyNotFound)
	}
	return nil
}

// OpenGatewayKey is the key a Bearer names for a call to teamID's gateway,
// or nil: unknown, expired or of another team. It belongs to the team, so no
// member's leaving closes it; revoking it does. A use moves its last-used
// time on, at most once a minute.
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
	if k.UsedAt == nil || now.Sub(*k.UsedAt) >= gatewayKeyTouch {
		if err := s.DB.GatewayKey.UpdateOneID(k.ID).SetUsedAt(now).Exec(ctx); err != nil && !ent.IsNotFound(err) {
			return nil, err
		}
	}
	return k, nil
}
