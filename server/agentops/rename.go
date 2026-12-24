package agentops

import "context"

func Rename(title string) map[string]any { return map[string]any{"title": title} }

type revisionKey struct{}

// WithExpectedRevision binds an in-process rename to the document reviewed
// by the member. It grants no access and cannot be set by an external client.
func WithExpectedRevision(ctx context.Context, revision string) context.Context {
	return context.WithValue(ctx, revisionKey{}, revision)
}
func ExpectedRevision(ctx context.Context) string {
	s, _ := ctx.Value(revisionKey{}).(string)
	return s
}
