package httpapi_test

import (
	"testing"

	"github.com/dsh-teamwork/dsh-teamwork-platform/server/internal/testdb"
)

func TestMain(m *testing.M) {
	defer testdb.PostgresTemplate()()
	m.Run()
}
