package config

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	AppName         string
	AppVersion      string
	Env             string
	Host            string
	Port            string
	LogLevel        string
	LogFormat       string
	LogVerbose      bool
	LogNoColor      bool
	DBDriver        string
	DatabaseURL     string
	DatabasePath    string
	CORSOrigins     []string
	TrustProxy      bool
	TrustedProxies  []string
	ShutdownTimeout time.Duration

	DBMaxOpenConns int
	DBMaxIdleConns int
	DBConnMaxLife  time.Duration

	JWTSecret                 string
	JWTIssuer                 string
	JWTAudience               string
	AccessTokenTTL            time.Duration
	SessionTTL                time.Duration
	AbsoluteSessionTTL        time.Duration
	AbsoluteSessionTTLEnforce bool
	RefreshTokenTTL           time.Duration
	absoluteSessionTTLErr     error

	CookieDomain   string
	CookieSecure   bool
	CookieSameSite string

	SMTPHost     string
	SMTPPort     string
	SMTPUsername string
	SMTPPassword string
	SMTPFrom     string

	AuthMaxFailedAttempts int
	AuthLockoutDuration   time.Duration
	AuthRateLimitPerMin   int

	MCPStaleThreshold    time.Duration
	MCPReaperInterval    time.Duration
	MCPReaperEnabled     bool
	MCPActivityRetention time.Duration
}

func (c Config) IsDevOrTest() bool {
	return strings.EqualFold(c.Env, "development") || strings.EqualFold(c.Env, "test")
}

func (c Config) Validate() error {
	if len(c.JWTSecret) < 32 {
		return errors.New("JWT_SECRET must be at least 32 characters")
	}
	if c.absoluteSessionTTLErr != nil {
		return c.absoluteSessionTTLErr
	}
	if c.AbsoluteSessionTTL <= 0 {
		return errors.New("ABSOLUTE_SESSION_TTL_HOURS must be greater than zero")
	}
	if c.SessionTTL > 0 && c.AbsoluteSessionTTL < c.SessionTTL {
		return errors.New("ABSOLUTE_SESSION_TTL_HOURS must be greater than or equal to SESSION_TTL_HOURS")
	}
	if !c.IsDevOrTest() {
		lowerSecret := strings.ToLower(c.JWTSecret)
		if strings.Contains(lowerSecret, "change-me") || strings.Contains(lowerSecret, "dev-secret") {
			return errors.New("JWT_SECRET must not use a placeholder value outside development/test")
		}
		if !c.CookieSecure {
			return errors.New("COOKIE_SECURE must be true outside development/test")
		}
		if len(c.CORSOrigins) == 0 {
			return errors.New("CORS_ORIGINS must be explicitly configured outside development/test")
		}
		for _, origin := range c.CORSOrigins {
			if origin == "*" {
				return errors.New("CORS_ORIGINS must not contain wildcard '*' outside development/test")
			}
		}
		if c.DBDriver == "postgres" && strings.TrimSpace(c.DatabaseURL) == "" {
			return errors.New("DATABASE_URL is required when DB_DRIVER=postgres")
		}
		if strings.TrimSpace(c.SMTPHost) == "" || strings.TrimSpace(c.SMTPFrom) == "" {
			return errors.New("SMTP_HOST and SMTP_FROM must be configured outside development/test")
		}
	}
	if c.TrustProxy {
		if len(c.TrustedProxies) == 0 {
			return errors.New("TRUSTED_PROXIES must be configured when TRUST_PROXY is true")
		}
		for _, entry := range c.TrustedProxies {
			trimmed := strings.TrimSpace(entry)
			if ip := net.ParseIP(trimmed); ip != nil {
				continue
			}
			_, ipNet, err := net.ParseCIDR(trimmed)
			if err != nil {
				return fmt.Errorf("invalid TRUSTED_PROXIES entry %q: %w", trimmed, err)
			}
			ones, _ := ipNet.Mask.Size()
			if ones == 0 {
				return fmt.Errorf("TRUSTED_PROXIES entry %q is too broad (wildcard CIDR is forbidden)", trimmed)
			}
		}
	}
	return nil
}

func Load() Config {
	_ = godotenv.Load()

	env := getEnv("APP_ENV", "development")
	dbURL := getEnv("DATABASE_URL", "")
	dbDriver := strings.ToLower(getEnv("DB_DRIVER", ""))
	if dbDriver == "" {
		if dbURL != "" {
			dbDriver = "postgres"
		} else {
			dbDriver = "sqlite"
		}
	}

	defaultOpen := 25
	defaultIdle := 5
	if dbDriver == "sqlite" {
		defaultOpen = 1
		defaultIdle = 1
	}

	jwtSecret := getEnv("JWT_SECRET", "")
	if jwtSecret == "" && (strings.EqualFold(env, "development") || strings.EqualFold(env, "test")) {
		buf := make([]byte, 32)
		if _, err := rand.Read(buf); err == nil {
			jwtSecret = hex.EncodeToString(buf)
		} else {
			jwtSecret = fmt.Sprintf("ephemeral-%d", time.Now().UnixNano())
		}
	}

	absSessionTTLHours, absSessionTTLErr := parsePositiveEnvInt("ABSOLUTE_SESSION_TTL_HOURS", 2160)

	return Config{
		AppName:         getEnv("APP_NAME", "referenzo"),
		AppVersion:      getEnv("APP_VERSION", "0.1.0"),
		Env:             env,
		Host:            getEnv("SERVER_HOST", "127.0.0.1"),
		Port:            getEnv("SERVER_PORT", "8080"),
		LogLevel:        getEnv("LOG_LEVEL", "info"),
		LogFormat:       strings.ToLower(getEnv("LOG_FORMAT", "")),
		LogVerbose:      getEnvBool("LOG_VERBOSE", false),
		LogNoColor:      getEnvBool("LOG_NO_COLOR", false),
		DBDriver:        dbDriver,
		DatabaseURL:     dbURL,
		DatabasePath:    getEnv("DATABASE_PATH", "./data/referenzo.db"),
		CORSOrigins:     splitCSV(getEnv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")),
		TrustProxy:      getEnvBool("TRUST_PROXY", false),
		TrustedProxies:  splitCSV(getEnv("TRUSTED_PROXIES", "")),
		ShutdownTimeout: time.Duration(getEnvInt("SHUTDOWN_TIMEOUT_SECONDS", 10)) * time.Second,

		DBMaxOpenConns: getEnvInt("DB_MAX_OPEN_CONNS", defaultOpen),
		DBMaxIdleConns: getEnvInt("DB_MAX_IDLE_CONNS", defaultIdle),
		DBConnMaxLife:  time.Duration(getEnvInt("DB_CONN_MAX_LIFE_MINUTES", 30)) * time.Minute,

		JWTSecret:                 jwtSecret,
		JWTIssuer:                 getEnv("JWT_ISSUER", "referenzo"),
		JWTAudience:               getEnv("JWT_AUDIENCE", "referenzo-api"),
		AccessTokenTTL:            time.Duration(getEnvInt("ACCESS_TOKEN_TTL_MINUTES", 15)) * time.Minute,
		SessionTTL:                time.Duration(getEnvInt("SESSION_TTL_HOURS", 168)) * time.Hour,
		AbsoluteSessionTTL:        time.Duration(absSessionTTLHours) * time.Hour,
		AbsoluteSessionTTLEnforce: getEnvBool("ABSOLUTE_SESSION_TTL_ENFORCE", false),
		RefreshTokenTTL:           time.Duration(getEnvInt("REFRESH_TOKEN_TTL_HOURS", 720)) * time.Hour,
		absoluteSessionTTLErr:     absSessionTTLErr,

		CookieDomain:   getEnv("COOKIE_DOMAIN", ""),
		CookieSecure:   getEnvBool("COOKIE_SECURE", !strings.EqualFold(env, "development") && !strings.EqualFold(env, "test")),
		CookieSameSite: getEnv("COOKIE_SAMESITE", "Lax"),

		SMTPHost:     getEnv("SMTP_HOST", ""),
		SMTPPort:     getEnv("SMTP_PORT", "587"),
		SMTPUsername: getEnv("SMTP_USERNAME", ""),
		SMTPPassword: getEnv("SMTP_PASSWORD", ""),
		SMTPFrom:     getEnv("SMTP_FROM", ""),

		AuthMaxFailedAttempts: getEnvInt("AUTH_MAX_FAILED_ATTEMPTS", 5),
		AuthLockoutDuration:   time.Duration(getEnvInt("AUTH_LOCKOUT_MINUTES", 15)) * time.Minute,
		AuthRateLimitPerMin:   getEnvInt("AUTH_RATE_LIMIT_PER_MIN", 20),

		MCPStaleThreshold:    time.Duration(getEnvInt("MCP_STALE_THRESHOLD_MINUTES", 30)) * time.Minute,
		MCPReaperInterval:    time.Duration(getEnvInt("MCP_REAPER_INTERVAL_SECONDS", 60)) * time.Second,
		MCPReaperEnabled:     getEnvBool("MCP_REAPER_ENABLED", true),
		MCPActivityRetention: time.Duration(getEnvInt("MCP_ACTIVITY_RETENTION_DAYS", 30)) * 24 * time.Hour,
	}
}

func (c Config) Address() string {
	return c.Host + ":" + c.Port
}

func getEnv(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func parsePositiveEnvInt(key string, fallback int) (int, error) {
	raw, ok := os.LookupEnv(key)
	if !ok {
		return fallback, nil
	}
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return fallback, nil
	}
	value, err := strconv.Atoi(trimmed)
	if err != nil || value <= 0 {
		return 0, fmt.Errorf("%s must be a positive integer, got %q", key, trimmed)
	}
	return value, nil
}

func getEnvInt(key string, fallback int) int {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value <= 0 {
		return fallback
	}
	return value
}

func getEnvBool(key string, fallback bool) bool {
	raw := strings.TrimSpace(strings.ToLower(os.Getenv(key)))
	switch raw {
	case "true", "1", "yes":
		return true
	case "false", "0", "no":
		return false
	default:
		return fallback
	}
}

func splitCSV(raw string) []string {
	parts := strings.Split(raw, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			result = append(result, trimmed)
		}
	}
	return result
}
