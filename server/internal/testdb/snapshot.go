package testdb

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"sync"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/db"
	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/ids"
)

// Only the common history is shared. Every copy still goes through db.Open,
// including its checksum checks, hooks and any edition-specific migrations.
func migrateBase(raw string) error {
	target, err := db.Resolve(raw, "")
	if err != nil {
		return err
	}
	client, conn, err := db.Open(context.Background(), target)
	if err != nil {
		return err
	}
	if target.Driver == "sqlite" {
		if _, err = conn.Exec("PRAGMA wal_checkpoint(TRUNCATE)"); err != nil {
			client.Close()
			return err
		}
	}
	return client.Close()
}

// Never hand out the source file or copy a database with an open writer.
var sqliteImage = sync.OnceValues(func() ([]byte, error) {
	dir, err := os.MkdirTemp("", "testdb-image-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "base.sqlite")
	if err := migrateBase("sqlite://" + filepath.ToSlash(path)); err != nil {
		return nil, err
	}
	return os.ReadFile(path)
})

var pgServer, pgTemplate string

// PostgresTemplate is for a suite's TestMain, before m.Run. Defer the returned
// cleanup until all tests and their per-database cleanups have finished.
func PostgresTemplate() func() {
	server := os.Getenv("TEST_POSTGRES_URL")
	if server == "" {
		return func() {}
	}
	u, err := url.Parse(server)
	if err != nil {
		panic(err)
	}
	target, err := db.Resolve(server, "")
	if err != nil {
		panic(err)
	}
	admin, err := sql.Open(target.Driver, target.DSN)
	if err != nil {
		panic(err)
	}
	name := "base_" + ids.New()
	if _, err := admin.Exec(fmt.Sprintf(`CREATE DATABASE "%s"`, name)); err != nil {
		admin.Close()
		panic(err)
	}
	drop := func() {
		defer admin.Close()
		if _, err := admin.Exec(fmt.Sprintf(`DROP DATABASE "%s"`, name)); err != nil {
			panic(err)
		}
	}
	u.Path = "/" + name
	if err := migrateBase(u.String()); err != nil {
		drop()
		panic(err)
	}
	pgServer, pgTemplate = server, name
	return drop
}
