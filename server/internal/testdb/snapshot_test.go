package testdb

import "testing"

func TestMain(m *testing.M) {
	defer PostgresTemplate()()
	m.Run()
}

func TestCopiesAreIndependent(t *testing.T) {
	Each(t, func(t *testing.T, first *DB) {
		const create = "CREATE TABLE isolation_probe (id INT PRIMARY KEY)"
		if _, err := first.SQL.Exec(create); err != nil {
			t.Fatal(err)
		}
		second := New(t, first.Name)
		if _, err := second.SQL.Exec(create); err != nil {
			t.Fatalf("second copy inherited the first copy's table: %v", err)
		}
		for _, d := range []*DB{first, second} {
			var count int
			if err := d.SQL.QueryRow("SELECT COUNT(*) FROM schema_migrations").Scan(&count); err != nil || count == 0 {
				t.Fatalf("missing migrations: %d, %v", count, err)
			}
		}
		empty, _ := Empty(t, first.Name)
		if _, err := empty.Exec("CREATE TABLE schema_migrations (id INT PRIMARY KEY)"); err != nil {
			t.Fatalf("Empty inherited migrations: %v", err)
		}
	})
}
