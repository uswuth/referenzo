package shared

const (
	BeanConfig     = "platform.config"
	BeanLogger     = "platform.logger"
	BeanDB         = "platform.database"
	BeanValidator  = "shared.validator"
	BeanJWTManager = "shared.jwt_manager"
	BeanMailer     = "platform.mailer"

	BeanHealthService    = "health.service"
	BeanHealthController = "health.controller"

	BeanIdentityRepository = "identity.repository"
	BeanIdentityService    = "identity.service"

	BeanSessionRepository = "sessions.repository"
	BeanSessionService    = "sessions.service"
	BeanSessionController = "sessions.controller"

	BeanAuthService    = "auth.service"
	BeanAuthController = "auth.controller"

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
)
