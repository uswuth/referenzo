package app

import (
	"context"
	"fmt"

	"referenzo/backend/internal/shared"
)

// SeedBeans returns the ordered list of all registered module seeder bean IDs.
// Add new module seeders here so `go run ./cmd/seed` executes them automatically.
func SeedBeans() []string {
	return []string{
		shared.BeanGeographySeeder,
		shared.BeanMcpAgentCatalogSeeder,
		shared.BeanAuthDevSeeder,
	}
}

// RunSeeds resolves every registered seeder from the initialized DI container
// and executes it idempotently.
func (a *Application) RunSeeds(ctx context.Context) ([]shared.SeedResult, error) {
	beanIDs := SeedBeans()
	results := make([]shared.SeedResult, 0, len(beanIDs))

	for _, id := range beanIDs {
		if err := ctx.Err(); err != nil {
			return results, err
		}
		seeder, err := shared.Resolve[shared.Seeder](id)
		if err != nil {
			return results, fmt.Errorf("resolve seeder %q: %w", id, err)
		}
		res, err := seeder.Seed(ctx)
		if err != nil {
			return results, fmt.Errorf("seed module %q: %w", seeder.Name(), err)
		}
		results = append(results, res)
	}

	return results, nil
}
