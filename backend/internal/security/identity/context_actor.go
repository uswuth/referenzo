package identity

import "context"

// LocalActorKey is the Fiber request local key storing a verified canonical Actor.
const LocalActorKey = "rfz_security_actor"

type actorContextKey struct{}

// WithActor attaches a canonical Actor to a Go context.
func WithActor(ctx context.Context, actor Actor) context.Context {
	return context.WithValue(ctx, actorContextKey{}, actor)
}

// ActorFromContext retrieves the canonical Actor from a Go context, if present.
func ActorFromContext(ctx context.Context) (Actor, bool) {
	if ctx == nil {
		return Actor{}, false
	}
	actor, ok := ctx.Value(actorContextKey{}).(Actor)
	return actor, ok
}
