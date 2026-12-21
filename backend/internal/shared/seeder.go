package shared

import "context"

// SeedResult reports the outcome of running a single module seeder.
type SeedResult struct {
	Module  string
	Skipped bool
	Summary string
}

// Seeder is implemented by each module that provides idempotent seed data.
type Seeder interface {
	Name() string
	Seed(ctx context.Context) (SeedResult, error)
}
