package logger

import (
	"io"
	"log/slog"
	"os"
	"strings"

	"charm.land/lipgloss/v2"
	charmlog "charm.land/log/v2"
	"github.com/charmbracelet/colorprofile"
)

// Options configures application logger creation.
type Options struct {
	Level   string
	Env     string
	Format  string // "pretty" | "logfmt" | "text" | "json" | "" (auto by env)
	Verbose bool
	NoColor bool
	Output  io.Writer
}

// New preserves the original constructor signature while using charm.land/log/v2
// for colored, observable terminal logs in non-production environments.
func New(level, env string) *slog.Logger {
	return NewWithOptions(Options{
		Level: level,
		Env:   env,
	})
}

// NewWithOptions creates a configured *slog.Logger backed by charm.land/log/v2
// for pretty/logfmt terminal output and stdlib slog handlers for JSON/text.
func NewWithOptions(opts Options) *slog.Logger {
	out := opts.Output
	if out == nil {
		out = os.Stdout
	}

	slogLevel := ParseLevel(opts.Level)
	verbose := opts.Verbose || slogLevel <= slog.LevelDebug
	format := ResolveFormat(opts.Format, opts.Env)

	handlerOpts := &slog.HandlerOptions{
		Level:     slogLevel,
		AddSource: verbose,
	}

	var handler slog.Handler
	switch format {
	case "json":
		handler = slog.NewJSONHandler(out, handlerOpts)
	case "text":
		handler = slog.NewTextHandler(out, handlerOpts)
	case "logfmt":
		cl := charmlog.NewWithOptions(out, charmlog.Options{
			Level:           toCharmLevel(slogLevel),
			ReportTimestamp: true,
			TimeFormat:      "15:04:05.000",
			ReportCaller:    verbose,
			Formatter:       charmlog.LogfmtFormatter,
		})
		handler = cl
	default:
		cl := charmlog.NewWithOptions(out, charmlog.Options{
			Level:           toCharmLevel(slogLevel),
			ReportTimestamp: true,
			TimeFormat:      "15:04:05.000",
			ReportCaller:    verbose,
			Formatter:       charmlog.TextFormatter,
		})
		if shouldUseColor(out, opts.NoColor, opts.Env) {
			cl.SetColorProfile(colorprofile.TrueColor)
		} else {
			cl.SetColorProfile(colorprofile.NoTTY)
		}
		cl.SetStyles(buildCharmStyles())
		handler = cl
	}

	return slog.New(handler)
}

func toCharmLevel(lvl slog.Level) charmlog.Level {
	switch {
	case lvl <= slog.LevelDebug:
		return charmlog.DebugLevel
	case lvl >= slog.LevelError:
		return charmlog.ErrorLevel
	case lvl >= slog.LevelWarn:
		return charmlog.WarnLevel
	default:
		return charmlog.InfoLevel
	}
}

func buildCharmStyles() *charmlog.Styles {
	styles := charmlog.DefaultStyles()

	styles.Timestamp = lipgloss.NewStyle().Foreground(lipgloss.Color("244"))
	styles.Caller = lipgloss.NewStyle().Foreground(lipgloss.Color("242"))
	styles.Key = lipgloss.NewStyle().Foreground(lipgloss.Color("245"))
	styles.Value = lipgloss.NewStyle().Foreground(lipgloss.Color("252"))
	styles.Separator = lipgloss.NewStyle().Foreground(lipgloss.Color("240"))

	styles.Levels[charmlog.DebugLevel] = lipgloss.NewStyle().
		SetString("DBG").
		Bold(true).
		Foreground(lipgloss.Color("141"))
	styles.Levels[charmlog.InfoLevel] = lipgloss.NewStyle().
		SetString("INF").
		Bold(true).
		Foreground(lipgloss.Color("42"))
	styles.Levels[charmlog.WarnLevel] = lipgloss.NewStyle().
		SetString("WRN").
		Bold(true).
		Foreground(lipgloss.Color("214"))
	styles.Levels[charmlog.ErrorLevel] = lipgloss.NewStyle().
		SetString("ERR").
		Bold(true).
		Foreground(lipgloss.Color("203"))

	// Highlight key observability attributes for fast visual scanning.
	styles.Keys["error"] = lipgloss.NewStyle().Foreground(lipgloss.Color("203")).Bold(true)
	styles.Values["error"] = lipgloss.NewStyle().Foreground(lipgloss.Color("203"))
	styles.Keys["err"] = lipgloss.NewStyle().Foreground(lipgloss.Color("203")).Bold(true)
	styles.Values["err"] = lipgloss.NewStyle().Foreground(lipgloss.Color("203"))

	styles.Values["method"] = lipgloss.NewStyle().Foreground(lipgloss.Color("81")).Bold(true)
	styles.Values["path"] = lipgloss.NewStyle().Foreground(lipgloss.Color("255"))
	styles.Values["status"] = lipgloss.NewStyle().Foreground(lipgloss.Color("42")).Bold(true)
	styles.Values["duration"] = lipgloss.NewStyle().Foreground(lipgloss.Color("178"))
	styles.Values["duration_ms"] = lipgloss.NewStyle().Foreground(lipgloss.Color("178"))
	styles.Values["component"] = lipgloss.NewStyle().Foreground(lipgloss.Color("147"))
	styles.Values["request_id"] = lipgloss.NewStyle().Foreground(lipgloss.Color("244"))
	styles.Values["sql"] = lipgloss.NewStyle().Foreground(lipgloss.Color("75"))

	return styles
}

// ParseLevel converts a config string into slog.Level.
func ParseLevel(level string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(level)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

// ResolveFormat resolves the active log format from explicit config and environment.
func ResolveFormat(format, env string) string {
	switch strings.ToLower(strings.TrimSpace(format)) {
	case "json":
		return "json"
	case "text":
		return "text"
	case "logfmt":
		return "logfmt"
	case "pretty":
		return "pretty"
	}
	if strings.EqualFold(env, "production") {
		return "json"
	}
	return "pretty"
}

func shouldUseColor(out io.Writer, explicitNoColor bool, env string) bool {
	if explicitNoColor || strings.TrimSpace(os.Getenv("NO_COLOR")) != "" {
		return false
	}
	if force := strings.TrimSpace(os.Getenv("FORCE_COLOR")); force != "" && force != "0" {
		return true
	}
	if f, ok := out.(*os.File); ok {
		if info, err := f.Stat(); err == nil && (info.Mode()&os.ModeCharDevice) != 0 {
			return true
		}
	}
	// Under hot-reload runners like Air on Windows, stdout is often piped even
	// though the parent terminal supports ANSI colors.
	return strings.EqualFold(env, "development")
}

// FormatStartupTable renders a clean bordered key-value table for server boot
// using charm.land/lipgloss/v2.
func FormatStartupTable(title string, rows [][2]string, useColor bool) string {
	if len(rows) == 0 {
		return ""
	}
	keyWidth := 0
	valWidth := 0
	for _, row := range rows {
		if len(row[0]) > keyWidth {
			keyWidth = len(row[0])
		}
		if len(row[1]) > valWidth {
			valWidth = len(row[1])
		}
	}

	titleStyle := lipgloss.NewStyle().Bold(true)
	keyStyle := lipgloss.NewStyle()
	valStyle := lipgloss.NewStyle()
	sepStyle := lipgloss.NewStyle()
	boxStyle := lipgloss.NewStyle().
		Border(lipgloss.RoundedBorder()).
		Padding(0, 1)

	if useColor {
		titleStyle = titleStyle.Foreground(lipgloss.Color("81"))
		keyStyle = keyStyle.Foreground(lipgloss.Color("245"))
		valStyle = valStyle.Foreground(lipgloss.Color("255"))
		sepStyle = sepStyle.Foreground(lipgloss.Color("240"))
		boxStyle = boxStyle.BorderForeground(lipgloss.Color("240"))
	}

	var b strings.Builder
	b.WriteString(titleStyle.Render(title))
	b.WriteByte('\n')
	b.WriteString(sepStyle.Render(strings.Repeat("─", keyWidth+3+valWidth)))
	for _, row := range rows {
		b.WriteByte('\n')
		b.WriteString(keyStyle.Render(padRight(row[0], keyWidth)))
		b.WriteString(sepStyle.Render(" : "))
		b.WriteString(valStyle.Render(padRight(row[1], valWidth)))
	}

	return boxStyle.Render(b.String()) + "\n"
}

func padRight(s string, width int) string {
	if len(s) >= width {
		return s
	}
	return s + strings.Repeat(" ", width-len(s))
}
