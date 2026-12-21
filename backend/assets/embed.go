package assets

import (
	"embed"
	"io/fs"
	"path"
	"strings"
)

//go:embed agent-icons/*.svg agent-icons/manifest.json
var agentIconsFS embed.FS

// ReadAgentCatalogManifest returns the embedded agent-icons/manifest.json bytes.
func ReadAgentCatalogManifest() ([]byte, error) {
	return agentIconsFS.ReadFile("agent-icons/manifest.json")
}

// ReadAgentIcon returns the embedded SVG bytes for a safe filename (e.g. "claude.svg").
// Returns fs.ErrNotExist for unknown files or invalid paths.
func ReadAgentIcon(filename string) ([]byte, error) {
	clean := path.Base(strings.TrimSpace(filename))
	if clean == "" || clean == "." || clean == ".." || !strings.HasSuffix(clean, ".svg") {
		return nil, fs.ErrNotExist
	}
	return agentIconsFS.ReadFile(path.Join("agent-icons", clean))
}
