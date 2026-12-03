package team

import (
	"bytes"
	"context"
	"errors"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"regexp"
	"slices"
	"strings"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/predicate"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db/ent/user"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/ids"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/wire"
)

// An avatar is the picture an account uploads (ADR 0085): its bytes in object
// storage under avatars/{id}, a fresh id for each upload, and its address,
// AvatarPath and the id, in users.image. A Google account's picture is copied
// here too (ADR 0087); one made before that may still hold Google's address.
// Anyone holding the address can read it, as with Google's own.

const (
	// AvatarMaxBytes is the largest avatar accepted; the console sends a
	// square of at most 512 pixels.
	AvatarMaxBytes = 512 << 10
	// AvatarPath is where an uploaded avatar is served, before its id.
	AvatarPath = "/api/avatars/"
)

// faceID is a face as @dsh-teamwork/shared's personFaceId writes it: a team
// icon plate's id, the hair and the way it faces. A client draws one it does
// not know as the face the account id picks.
var faceID = regexp.MustCompile(`^pf:[a-z][a-z0-9-]{0,39}\.(short|bun|long)\.(left|right)$`)

var avatarID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,32}$`)

var avatarTypes = []string{"image/png", "image/jpeg", "image/webp"}

// AvatarType is the type b's bytes say they are, or "" when they are not a
// PNG, JPEG or WebP image.
func AvatarType(b []byte) string {
	if t := http.DetectContentType(b); slices.Contains(avatarTypes, t) {
		return t
	}
	return ""
}

var errNoStorage = errors.New("avatars need object storage, which this process has none of")

// SetAvatar stores b as the account's avatar and points the account at it.
// The uploaded avatar it replaces is deleted; an upload that lost a race with
// another deletes its own bytes and answers with the winner.
func (s *Service) SetAvatar(ctx context.Context, userID string, b []byte) (*ent.User, error) {
	if s.Objects == nil {
		return nil, errNoStorage
	}
	if len(b) > AvatarMaxBytes {
		return nil, wire.E(http.StatusRequestEntityTooLarge, wire.PayloadTooLarge)
	}
	if AvatarType(b) == "" {
		return nil, wire.E(http.StatusBadRequest, wire.AvatarInvalid)
	}
	u, err := s.DB.User.Get(ctx, userID)
	if err != nil {
		return nil, err
	}
	id := ids.New()
	if err := s.Objects.PutAvatar(ctx, id, bytes.NewReader(b), int64(len(b))); err != nil {
		return nil, err
	}
	image := AvatarPath + id
	n, err := s.DB.User.Update().Where(user.ID(userID), sameImage(u.Image)).SetImage(image).Save(ctx)
	if err != nil || n == 0 {
		s.forgetAvatar(ctx, &image)
		if err != nil {
			return nil, err
		}
		return s.DB.User.Get(ctx, userID)
	}
	s.forgetAvatar(ctx, u.Image)
	return s.DB.User.Get(ctx, userID)
}

// SetFace is the account choosing one of the clients' drawn faces in place of
// a picture. The uploaded avatar it replaces is deleted; of two changes at
// once the first lands and the second answers with it.
func (s *Service) SetFace(ctx context.Context, userID, face string) (*ent.User, error) {
	if !faceID.MatchString(face) {
		return nil, wire.E(http.StatusBadRequest, wire.FaceInvalid)
	}
	u, err := s.DB.User.Get(ctx, userID)
	if err != nil {
		return nil, err
	}
	n, err := s.DB.User.Update().Where(user.ID(userID), sameImage(u.Image)).SetImage(face).Save(ctx)
	if err != nil {
		return nil, err
	}
	if n > 0 {
		s.forgetAvatar(ctx, u.Image)
	}
	return s.DB.User.Get(ctx, userID)
}

// ClearAvatar takes the account's picture or chosen face away, so the face its
// id picks shows instead.
func (s *Service) ClearAvatar(ctx context.Context, userID string) (*ent.User, error) {
	u, err := s.DB.User.Get(ctx, userID)
	if err != nil {
		return nil, err
	}
	if u.Image == nil {
		return u, nil
	}
	if _, err := s.DB.User.Update().Where(user.ID(userID), sameImage(u.Image)).ClearImage().Save(ctx); err != nil {
		return nil, err
	}
	s.forgetAvatar(ctx, u.Image)
	return s.DB.User.Get(ctx, userID)
}

// OpenAvatar is an uploaded avatar's bytes; one that does not exist is 404.
func (s *Service) OpenAvatar(ctx context.Context, id string) (io.ReadCloser, error) {
	if s.Objects == nil {
		return nil, errNoStorage
	}
	if !avatarID.MatchString(id) {
		return nil, wire.E(http.StatusNotFound, "not_found")
	}
	r, err := s.Objects.OpenAvatar(ctx, id)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, wire.E(http.StatusNotFound, "not_found")
	}
	return r, err
}

// sameImage holds an update to the picture read before it, so of two changes
// at once only one lands.
func sameImage(image *string) predicate.User {
	if image == nil {
		return user.ImageIsNil()
	}
	return user.Image(*image)
}

// forgetAvatar deletes the bytes of an uploaded avatar nothing names any
// more. A file left behind by a failed delete is logged, not a failure.
func (s *Service) forgetAvatar(ctx context.Context, image *string) {
	if image == nil || s.Objects == nil || !strings.HasPrefix(*image, AvatarPath) {
		return
	}
	id := strings.TrimPrefix(*image, AvatarPath)
	if err := s.Objects.DeleteAvatar(context.WithoutCancel(ctx), id); err != nil {
		slog.Warn("replaced avatar left in storage", "avatar", id, "error", err)
	}
}
