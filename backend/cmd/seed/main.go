package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/platform/config"
)

func main() {
	timeout := flag.Duration("timeout", 2*time.Minute, "Seed operation timeout")
	flag.Parse()

	cfg := config.Load()
	application, err := app.New(cfg)
	if err != nil {
		fmt.Fprintf(os.Stderr, "initialize application: %v\n", err)
		os.Exit(1)
	}

	ctx, cancel := context.WithTimeout(context.Background(), *timeout)
	defer cancel()

	results, err := application.RunSeeds(ctx)
	shutdownErr := application.Shutdown(ctx)
	if err != nil {
		fmt.Fprintf(os.Stderr, "seed failed: %v\n", err)
		os.Exit(1)
	}
	if shutdownErr != nil {
		fmt.Fprintf(os.Stderr, "shutdown warning: %v\n", shutdownErr)
	}

	for _, res := range results {
		status := "seeded"
		if res.Skipped {
			status = "skipped"
		}
		fmt.Printf("[%s] %s: %s\n", status, res.Module, res.Summary)
	}
}
