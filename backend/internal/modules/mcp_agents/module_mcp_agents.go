package mcpagents

import (
	"reflect"

	"referenzo/backend/internal/shared"
)

func RegisterBeans() error {
	return shared.RegisterBeans(
		shared.BeanDef{ID: shared.BeanMcpAgentRepository, Type: reflect.TypeOf((*McpAgentRepository)(nil))},
		shared.BeanDef{ID: shared.BeanMcpAgentService, Type: reflect.TypeOf((*McpAgentService)(nil))},
		shared.BeanDef{ID: shared.BeanMcpAgentController, Type: reflect.TypeOf((*McpAgentController)(nil))},
		shared.BeanDef{ID: shared.BeanMcpAgentCatalogSeeder, Type: reflect.TypeOf((*McpAgentCatalogSeeder)(nil))},
		shared.BeanDef{ID: shared.BeanMcpEventPublisher, Type: reflect.TypeOf((*InMemoryEventBus)(nil))},
		shared.BeanDef{ID: shared.BeanMcpProtocolServer, Type: reflect.TypeOf((*McpProtocolServer)(nil))},
	)
}
