package logger

import (
	"bytes"
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

func TestCharmLoggerPrettyNoColor(t *testing.T) {
	var buf bytes.Buffer
	log := NewWithOptions(Options{
		Level:   "info",
		Env:     "development",
		Format:  "pretty",
		NoColor: true,
		Output:  &buf,
	})

	log.Info("http request",
		"request_id", "b727a5eb-aae5-4daf-8ae7-9c26352f53c8",
		"method", "GET",
		"path", "/api/v1/profiles/me",
		"status", 200,
		"duration", "4.2ms",
	)

	out := buf.String()
	if strings.Contains(out, "\x1b[") {
		t.Fatalf("expected no ANSI codes when NoColor=true, got %q", out)
	}
	for _, expected := range []string{"INF", "http request", "method=GET", "path=/api/v1/profiles/me", "status=200", "duration=4.2ms"} {
		if !strings.Contains(out, expected) {
			t.Fatalf("expected %q in output, got %q", expected, out)
		}
	}
}

func TestCharmLoggerPrettyColorAndVerboseCaller(t *testing.T) {
	var buf bytes.Buffer
	log := NewWithOptions(Options{
		Level:   "debug",
		Env:     "development",
		Format:  "pretty",
		Verbose: true,
		Output:  &buf,
	})

	log.Error("database failure", "component", "gorm", "error", errors.New("connection refused"))

	out := buf.String()
	if !strings.Contains(out, "\x1b[") {
		t.Fatalf("expected ANSI color codes in development pretty mode, got %q", out)
	}
	if !strings.Contains(out, "ERR") || !strings.Contains(out, "connection refused") {
		t.Fatalf("expected ERR badge and error message, got %q", out)
	}
	if !strings.Contains(out, "logger_test.go") {
		t.Fatalf("expected caller source location in verbose/debug mode, got %q", out)
	}
}

func TestCharmLoggerLogfmt(t *testing.T) {
	var buf bytes.Buffer
	log := NewWithOptions(Options{
		Level:  "info",
		Env:    "development",
		Format: "logfmt",
		Output: &buf,
	})

	log.Info("mcp connected", "agent", "claude", "transport", "http")

	out := buf.String()
	for _, expected := range []string{"level=info", "msg=\"mcp connected\"", "agent=claude", "transport=http"} {
		if !strings.Contains(out, expected) {
			t.Fatalf("expected %q in logfmt output, got %q", expected, out)
		}
	}
}

func TestProductionDefaultsToJSON(t *testing.T) {
	var buf bytes.Buffer
	log := NewWithOptions(Options{
		Level:  "info",
		Env:    "production",
		Output: &buf,
	})

	log.Info("boot", "port", 8080)

	var decoded map[string]any
	if err := json.Unmarshal(buf.Bytes(), &decoded); err != nil {
		t.Fatalf("expected valid JSON in production mode, got %q: %v", buf.String(), err)
	}
	if decoded["msg"] != "boot" {
		t.Fatalf("unexpected msg field: %v", decoded["msg"])
	}
}

func TestFormatStartupTable(t *testing.T) {
	table := FormatStartupTable("referenzo v0.1.0", [][2]string{
		{"Server", "http://127.0.0.1:8080"},
		{"Env", "development"},
	}, false)

	for _, expected := range []string{"╭", "╰", "referenzo v0.1.0", "Server", "http://127.0.0.1:8080", "Env", "development"} {
		if !strings.Contains(table, expected) {
			t.Fatalf("expected startup table to contain %q, got:\n%s", expected, table)
		}
	}
}
