package db

import (
	"context"
	"database/sql"
)

// MigrateUntil applies the open history up to and including version, so a
// test can write rows in the shape one migration starts from.
func MigrateUntil(ctx context.Context, conn *sql.DB, d, version string) error {
	return migrateUntil(ctx, conn, d, version)
}
