package mcpagents

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/assets"
	"referenzo/backend/internal/shared"
)

// McpAgentCatalogSeeder idempotently seeds the AI harness catalog from the
// embedded backend/assets/agent-icons/manifest.json synced from the frontend catalog.
type McpAgentCatalogSeeder struct {
	Repository McpAgentRepositoryInterface `di.inject:"mcp_agents.repository"`
	Logger     *slog.Logger                `di.inject:"platform.logger"`
}

type catalogManifest struct {
	SchemaVersion int                    `json:"schemaVersion"`
	Entries       []catalogManifestEntry `json:"entries"`
}

type catalogManifestEntry struct {
	Slug          string `json:"slug"`
	CanonicalName string `json:"canonicalName"`
	Vendor        string `json:"vendor"`
	File          string `json:"file"`
	Source        string `json:"source"`
	License       string `json:"license"`
	WebsiteURL    string `json:"websiteUrl"`
}

var catalogAgentTypes = map[string]string{
	"cursor":         "ai_code_editor",
	"windsurf":       "ai_code_editor",
	"trae":           "ai_code_editor",
	"kiro":           "ai_code_editor",
	"zed":            "ai_code_editor",
	"antigravity":    "ai_code_editor",
	"vscode":         "ai_code_editor",
	"jetbrains":      "ai_code_editor",
	"webstorm":       "ai_code_editor",
	"pycharm":        "ai_code_editor",
	"intellij-idea":  "ai_code_editor",
	"neovim":         "ai_code_editor",
	"github-copilot": "ide_extension",
	"cline":          "ide_extension",
	"roo-code":       "ide_extension",
	"kilo-code":      "ide_extension",
	"sourcegraph":    "ide_extension",
	"qodo":           "ide_extension",
	"junie":          "ide_extension",
	"coderabbit":     "code_review_agent",
	"replit":         "cloud_agent",
	"lovable":        "cloud_agent",
	"v0":             "cloud_agent",
	"devin":          "cloud_agent",
	"manus":          "cloud_agent",
	"anthropic":      "provider",
	"openai":         "provider",
	"google-gemini":  "provider",
	"claude":         "ai_assistant",
	"pi":             "ai_assistant",
}

func (s *McpAgentCatalogSeeder) Name() string {
	return "mcp_agent_catalog"
}

func loadCatalogEntriesFromManifest(now time.Time) ([]McpAgentCatalog, error) {
	raw, err := assets.ReadAgentCatalogManifest()
	if err != nil {
		return nil, fmt.Errorf("read embedded agent catalog manifest: %w", err)
	}
	var manifest catalogManifest
	if err := json.Unmarshal(raw, &manifest); err != nil {
		return nil, fmt.Errorf("parse agent catalog manifest: %w", err)
	}

	entries := make([]McpAgentCatalog, 0, len(manifest.Entries))
	for _, item := range manifest.Entries {
		slug := strings.TrimSpace(item.Slug)
		if slug == "" || strings.TrimSpace(item.File) == "" {
			continue
		}
		agentType, ok := catalogAgentTypes[slug]
		if !ok {
			agentType = "coding_harness"
		}
		entries = append(entries, McpAgentCatalog{
			ID:            uuid.New(),
			Slug:          slug,
			CanonicalName: strings.TrimSpace(item.CanonicalName),
			Vendor:        strings.TrimSpace(item.Vendor),
			AgentType:     agentType,
			IconFile:      strings.TrimSpace(item.File),
			IconURL:       "/api/v1/agent-catalog/" + slug + "/icon",
			IconSource:    strings.TrimSpace(item.Source),
			IconLicense:   strings.TrimSpace(item.License),
			WebsiteURL:    strings.TrimSpace(item.WebsiteURL),
			CreatedAt:     now,
			UpdatedAt:     now,
		})
	}
	return entries, nil
}

func (s *McpAgentCatalogSeeder) Seed(ctx context.Context) (shared.SeedResult, error) {
	entries, err := loadCatalogEntriesFromManifest(time.Now().UTC())
	if err != nil {
		return shared.SeedResult{}, err
	}
	inserted, updated, err := s.Repository.UpsertCatalogEntries(ctx, entries)
	if err != nil {
		return shared.SeedResult{}, err
	}
	if inserted == 0 && updated == 0 {
		s.Logger.Info("mcp agent catalog already up to date; skipping")
		return shared.SeedResult{
			Module:  s.Name(),
			Skipped: true,
			Summary: "all catalog entries already present",
		}, nil
	}
	s.Logger.Info("seeded mcp agent catalog entries", "inserted", inserted, "updated", updated)
	return shared.SeedResult{
		Module:  s.Name(),
		Summary: fmt.Sprintf("seeded %d new, updated %d catalog entries", inserted, updated),
	}, nil
}
