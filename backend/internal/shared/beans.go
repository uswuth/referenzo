package shared

const (
	BeanConfig               = "platform.config"
	BeanLogger               = "platform.logger"
	BeanDB                   = "platform.database"
	BeanValidator            = "shared.validator"
	BeanJWTManager           = "shared.jwt_manager"
	BeanMailer               = "platform.mailer"
	BeanAuthorizationService = "security.authorization_service"

	BeanHealthService    = "health.service"
	BeanHealthController = "health.controller"

	BeanIdentityRepository = "identity.repository"
	BeanIdentityService    = "identity.service"

	BeanSessionRepository = "sessions.repository"
	BeanSessionService    = "sessions.service"
	BeanSessionController = "sessions.controller"

	BeanAuthService    = "auth.service"
	BeanAuthController = "auth.controller"
	BeanAuthDevSeeder  = "auth.dev_seeder"

	BeanDesktopAuthRepository = "desktopauth.repository"
	BeanDesktopAuthService    = "desktopauth.service"
	BeanDesktopAuthController = "desktopauth.controller"

	BeanProfileRepository = "profiles.repository"
	BeanProfileService    = "profiles.service"
	BeanProfileController = "profiles.controller"

	BeanGeographyRepository = "geography.repository"
	BeanGeographyService    = "geography.service"
	BeanGeographyController = "geography.controller"
	BeanGeographySeeder     = "geography.seeder"

	BeanWorkspaceRepository = "workspaces.repository"
	BeanWorkspaceService    = "workspaces.service"
	BeanWorkspaceController = "workspaces.controller"

	BeanMcpAgentRepository    = "mcp_agents.repository"
	BeanMcpAgentService       = "mcp_agents.service"
	BeanMcpAgentController    = "mcp_agents.controller"
	BeanMcpAgentCatalogSeeder = "mcp_agents.catalog_seeder"
	BeanMcpEventPublisher     = "mcp_agents.events"
	BeanMcpProtocolServer     = "mcp_agents.protocol_server"

	BeanContextSpacesRouter    = "contextspaces.router"
	BeanContextSpaceRepository = "contextspaces.repository"
	BeanContextSpaceService    = "contextspaces.service"
	BeanContextSpaceController = "contextspaces.controller"
	BeanContextSpaceRouter     = "contextspaces.space_router"
	BeanContextNodeRepository  = "contextspaces.node_repository"
	BeanContextNodeService     = "contextspaces.node_service"
	BeanContextNodeController  = "contextspaces.node_controller"
	BeanContextNodeRouter      = "contextspaces.node_router"
)
