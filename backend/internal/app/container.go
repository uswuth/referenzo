package app

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/goioc/di"
	"gorm.io/gorm"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/modules/auth"
	"referenzo/backend/internal/modules/contextspaces"
	"referenzo/backend/internal/modules/contextspaces/mcptools"
	"referenzo/backend/internal/modules/desktopauth"
	"referenzo/backend/internal/modules/geography"
	"referenzo/backend/internal/modules/health"
	"referenzo/backend/internal/modules/identity"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/profiles"
	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
	"referenzo/backend/internal/platform/logger"
	"referenzo/backend/internal/platform/mailer"
	"referenzo/backend/internal/router"
	secauthz "referenzo/backend/internal/security/authorization"
	"referenzo/backend/internal/shared"
)

var containerMu sync.Mutex

func AllModels() []any {
	models := []any{
		&identity.User{},
		&identity.UserCredential{},
		&identity.UserEmail{},
		&identity.ExternalIdentity{},
		&identity.EmailVerification{},
		&identity.PasswordResetToken{},
		&sessions.Session{},
		&sessions.RefreshToken{},
		&sessions.SessionDevice{},
		&sessions.AuthenticationEvent{},
		&desktopauth.DesktopAuthTransaction{},
		&profiles.UserProfile{},
		&profiles.UserAddress{},
		&geography.Country{},
		&geography.CountryCallingCode{},
		&geography.State{},
		&geography.County{},
		&geography.City{},
		&geography.PostalCode{},
		&geography.Timezone{},
		&geography.CountryTimezone{},
		&geography.GeoImport{},
		&workspaces.Workspace{},
		&workspaces.WorkspaceMember{},
		&workspaces.WorkspaceInvitation{},
		&mcpagents.McpAgent{},
		&mcpagents.McpAgentCatalog{},
		&mcpagents.McpAgentProfile{},
		&mcpagents.McpCredential{},
		&mcpagents.McpPermission{},
		&mcpagents.McpConnectionEvent{},
		&mcpagents.McpAgentConnection{},
		&mcpagents.McpRequestEvent{},
	}
	return append(models, contextspaces.AllModels()...)
}

func initializeContainer(cfg config.Config, injectedDB *gorm.DB) (*Application, error) {
	di.Close()

	cfgCopy := cfg
	if err := cfgCopy.Validate(); err != nil {
		return nil, fmt.Errorf("invalid configuration: %w", err)
	}
	log := logger.NewWithOptions(logger.Options{
		Level:   cfgCopy.LogLevel,
		Env:     cfgCopy.Env,
		Format:  cfgCopy.LogFormat,
		Verbose: cfgCopy.LogVerbose,
		NoColor: cfgCopy.LogNoColor,
	})

	db := injectedDB
	if db == nil {
		var err error
		db, err = database.New(database.Options{
			URL:             cfgCopy.DatabaseURL,
			MaxOpenConns:    cfgCopy.DBMaxOpenConns,
			MaxIdleConns:    cfgCopy.DBMaxIdleConns,
			ConnMaxLifetime: cfgCopy.DBConnMaxLife,
			LogLevel:        cfgCopy.LogLevel,
			Logger:          log,
		})
		if err != nil {
			return nil, fmt.Errorf("initialize database: %w", err)
		}
	}

	validator := shared.NewValidator()
	jwtMgr := shared.NewJWTManager(cfgCopy.JWTSecret, cfgCopy.JWTIssuer, cfgCopy.JWTAudience, cfgCopy.AccessTokenTTL)
	var mailClient mailer.Mailer
	if cfgCopy.SMTPHost != "" {
		mailClient = mailer.NewSMTPMailer(mailer.SMTPConfig{
			Host:     cfgCopy.SMTPHost,
			Port:     cfgCopy.SMTPPort,
			Username: cfgCopy.SMTPUsername,
			Password: cfgCopy.SMTPPassword,
			From:     cfgCopy.SMTPFrom,
		})
	} else {
		mailClient = mailer.NewMemoryMailer(log, cfgCopy.Env == "test")
	}

	infraBeans := []struct {
		id       string
		instance interface{}
	}{
		{shared.BeanConfig, &cfgCopy},
		{shared.BeanLogger, log},
		{shared.BeanDB, db},
		{shared.BeanValidator, validator},
		{shared.BeanJWTManager, jwtMgr},
		{shared.BeanMailer, mailClient},
	}
	for _, bean := range infraBeans {
		if err := shared.RegisterInstance(bean.id, bean.instance); err != nil {
			di.Close()
			_ = database.Close(db)
			return nil, err
		}
	}

	for _, register := range []func() error{
		secauthz.RegisterBeans,
		health.RegisterBeans,
		identity.RegisterBeans,
		sessions.RegisterBeans,
		profiles.RegisterBeans,
		auth.RegisterBeans,
		desktopauth.RegisterBeans,
		geography.RegisterBeans,
		workspaces.RegisterBeans,
		mcpagents.RegisterBeans,
		contextspaces.RegisterBeans,
	} {
		if err := register(); err != nil {
			di.Close()
			_ = database.Close(db)
			return nil, err
		}
	}

	if err := di.InitializeContainer(); err != nil {
		di.Close()
		_ = database.Close(db)
		return nil, fmt.Errorf("initialize di container: %w", err)
	}

	resolvedLog, err := shared.Resolve[*slog.Logger](shared.BeanLogger)
	if err != nil {
		return nil, err
	}
	resolvedDB, err := shared.Resolve[*gorm.DB](shared.BeanDB)
	if err != nil {
		return nil, err
	}
	healthCtrl, err := shared.Resolve[*health.HealthController](shared.BeanHealthController)
	if err != nil {
		return nil, err
	}
	sessionSvc, err := shared.Resolve[*sessions.SessionService](shared.BeanSessionService)
	if err != nil {
		return nil, err
	}
	sessionCtrl, err := shared.Resolve[*sessions.SessionController](shared.BeanSessionController)
	if err != nil {
		return nil, err
	}
	authCtrl, err := shared.Resolve[*auth.AuthController](shared.BeanAuthController)
	if err != nil {
		return nil, err
	}
	desktopAuthCtrl, err := shared.Resolve[*desktopauth.DesktopAuthController](shared.BeanDesktopAuthController)
	if err != nil {
		return nil, err
	}
	profileCtrl, err := shared.Resolve[*profiles.ProfileController](shared.BeanProfileController)
	if err != nil {
		return nil, err
	}
	geoCtrl, err := shared.Resolve[*geography.GeographyController](shared.BeanGeographyController)
	if err != nil {
		return nil, err
	}
	wsCtrl, err := shared.Resolve[*workspaces.WorkspaceController](shared.BeanWorkspaceController)
	if err != nil {
		return nil, err
	}
	mcpCtrl, err := shared.Resolve[*mcpagents.McpAgentController](shared.BeanMcpAgentController)
	if err != nil {
		return nil, err
	}
	csRouter, err := shared.Resolve[*contextspaces.Router](shared.BeanContextSpacesRouter)
	if err != nil {
		return nil, err
	}
	mcpSvc, err := shared.Resolve[*mcpagents.McpAgentService](shared.BeanMcpAgentService)
	if err != nil {
		return nil, err
	}
	mcpServer, err := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)
	if err != nil {
		return nil, err
	}
	mcpToolsRegistrar, err := shared.Resolve[*mcptools.Registrar](shared.BeanContextMcpToolsRegistrar)
	if err != nil {
		return nil, err
	}
	mcpToolsRegistrar.Attach(mcpServer)
	mcpSvc.SetSessionEvictor(mcpServer.EvictSession)
	mcpRepo, err := shared.Resolve[*mcpagents.McpAgentRepository](shared.BeanMcpAgentRepository)
	if err != nil {
		return nil, err
	}
	mcpEvents, err := shared.Resolve[mcpagents.EventPublisher](shared.BeanMcpEventPublisher)
	if err != nil {
		return nil, err
	}
	shutdownCtx, shutdownStop := context.WithCancel(context.Background())
	mcpCtrl.SetShutdownContext(shutdownCtx)

	reaper := &mcpagents.StaleConnectionReaper{
		Repository:          mcpRepo,
		Events:              mcpEvents,
		Logger:              resolvedLog,
		SessionEvictor:      mcpServer.EvictSession,
		InactivityThreshold: cfgCopy.MCPStaleThreshold,
		Interval:            cfgCopy.MCPReaperInterval,
		RetentionDuration:   cfgCopy.MCPActivityRetention,
	}

	fiberCfg := fiber.Config{
		AppName:      cfgCopy.AppName + " v" + cfgCopy.AppVersion,
		ErrorHandler: middleware.ErrorHandler(resolvedLog),
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
		BodyLimit:    2 * 1024 * 1024,
	}
	if cfgCopy.TrustProxy {
		fiberCfg.TrustProxy = true
		fiberCfg.ProxyHeader = fiber.HeaderXForwardedFor
		if len(cfgCopy.TrustedProxies) > 0 {
			fiberCfg.TrustProxyConfig = fiber.TrustProxyConfig{
				Proxies: cfgCopy.TrustedProxies,
			}
		}
	}
	fiberApp := fiber.New(fiberCfg)
	fiberApp.Use(middleware.RequestID())
	fiberApp.Use(middleware.Recover(resolvedLog))
	fiberApp.Use(middleware.SecurityHeaders(cfgCopy.CookieSecure))
	fiberApp.Use(middleware.CORS(cfgCopy.CORSOrigins))
	fiberApp.Use(middleware.RequestLogger(resolvedLog))

	authMW := middleware.RequireAuth(jwtMgr, sessionSvc)
	authRateLimit := middleware.RateLimit(cfgCopy.AuthRateLimitPerMin, time.Minute)
	publicRateLimit := middleware.RateLimit(120, time.Minute)

	// Mount Streamable HTTP MCP transport separate from /api/v1 REST endpoints.
	fiberApp.All("/mcp", mcpServer.FiberHandler())

	api := router.BaseGroup(fiberApp, cfgCopy.IsDevOrTest())
	api.Use(publicRateLimit)
	health.RegisterRoutes(api, healthCtrl)
	auth.RegisterRoutes(api, authCtrl, authMW, authRateLimit)
	desktopauth.RegisterRoutes(api, desktopAuthCtrl, authMW, authRateLimit)
	sessions.RegisterRoutes(api, sessionCtrl, authMW)
	profiles.RegisterRoutes(api, profileCtrl, authMW)
	geography.RegisterRoutes(api, geoCtrl)
	workspaces.RegisterRoutes(api, wsCtrl, authMW)
	mcpagents.RegisterRoutes(api, mcpCtrl, authMW)
	csRouter.RegisterRoutes(api, authMW)

	return &Application{
		Config:       cfgCopy,
		Logger:       resolvedLog,
		DB:           resolvedDB,
		Fiber:        fiberApp,
		Reaper:       reaper,
		shutdownStop: shutdownStop,
	}, nil
}
