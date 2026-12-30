import { z } from "zod";
import { apiRequest, type RequestOptions } from "@/lib/api";

export const workspaceSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().optional(),
  owner_id: z.string().optional(),
  my_role: z.string(),
  created_at: z.string(),
  updated_at: z.string().optional(),
});

export const registeredAgentSchema = z.object({
  id: z.string(),
  workspace_id: z.string(),
  owner_user_id: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.string(),
  catalog_slug: z.string().optional(),
  canonical_name: z.string().optional(),
  vendor: z.string().optional(),
  icon_url: z.string().optional(),
  icon_source: z.string().optional(),
  avatar_url: z.string().optional(),
  transport: z.string(),
  status: z.string(),
  symbol_key: z.string().optional(),
  accent_color: z.string().optional(),
  animated: z.boolean().optional(),
  scopes: z.array(z.string()).default([]),
  key_prefix: z.string().optional(),
  credential_valid: z.boolean(),
  active_connections: z.number().default(0),
  connected: z.boolean().default(false),
  latest_client_name: z.string().optional(),
  latest_client_version: z.string().optional(),
  current_activity: z.string().optional(),
  last_activity_at: z.string().nullable().optional(),
  last_connected_at: z.string().nullable().optional(),
  created_at: z.string(),
});

export const agentConnectionSchema = z.object({
  id: z.string(),
  session_id: z.string(),
  agent_id: z.string(),
  workspace_id: z.string(),
  owner_user_id: z.string(),
  context_space_id: z.string().nullable().optional(),
  project_id: z.string().optional(),
  transport: z.string(),
  status: z.enum(["connecting", "initialized", "disconnected", "failed"]),
  client_name: z.string().optional(),
  client_version: z.string().optional(),
  client_title: z.string().optional(),
  client_description: z.string().optional(),
  client_website_url: z.string().optional(),
  protocol_version: z.string().optional(),
  remote_addr: z.string().optional(),
  user_agent: z.string().optional(),
  disconnect_reason: z.string().optional(),
  error_message: z.string().optional(),
  connected_at: z.string(),
  initialized_at: z.string().nullable().optional(),
  last_activity_at: z.string(),
  disconnected_at: z.string().nullable().optional(),
});

export const requestOutcomeSchema = z.enum([
  "requested",
  "executing",
  "succeeded",
  "failed",
  "rejected",
  "cancelled",
]);

export const activityEventSchema = z.object({
  id: z.string(),
  request_id: z.string(),
  correlation_id: z.string(),
  connection_id: z.string().optional(),
  session_id: z.string().optional(),
  agent_id: z.string().optional(),
  workspace_id: z.string().optional(),
  owner_user_id: z.string().optional(),
  context_space_id: z.string().nullable().optional(),
  project_id: z.string().optional(),
  event_type: z.string(),
  method: z.string(),
  tool_name: z.string().optional(),
  outcome: requestOutcomeSchema,
  error_code: z.string().optional(),
  error_message: z.string().optional(),
  metadata_json: z.string().optional(),
  started_at: z.string(),
  completed_at: z.string().nullable().optional(),
  duration_ms: z.number(),
});

export const activityPageSchema = z.object({
  items: z.array(activityEventSchema),
  next_cursor: z.string().optional(),
  has_more: z.boolean(),
});

export const toolUsageSchema = z.object({
  tool_name: z.string(),
  count: z.number(),
  errors: z.number(),
});

export const agentSummarySchema = z.object({
  agent_id: z.string(),
  connected: z.boolean(),
  active_connections: z.number(),
  total_connections: z.number(),
  total_requests: z.number(),
  succeeded_requests: z.number(),
  failed_requests: z.number(),
  rejected_requests: z.number(),
  cancelled_requests: z.number(),
  avg_duration_ms: z.number(),
  last_activity_at: z.string().nullable().optional(),
  top_tools: z.array(toolUsageSchema).default([]),
});

export const observatorySummarySchema = z.object({
  workspace_id: z.string(),
  registered_agents: z.number(),
  connected_agents: z.number(),
  active_connections: z.number(),
  total_requests_24h: z.number(),
  error_count_24h: z.number(),
  last_activity_at: z.string().nullable().optional(),
  top_tools: z.array(toolUsageSchema).default([]),
});

export const sseAgentEventSchema = z.object({
  event_id: z.string().optional(),
  type: z.string(),
  timestamp: z.string(),
  request_id: z.string().optional(),
  correlation_id: z.string().optional(),
  connection_id: z.string().optional(),
  session_id: z.string().optional(),
  agent_id: z.string().optional(),
  workspace_id: z.string().optional(),
  owner_user_id: z.string().optional(),
  context_space_id: z.string().nullable().optional(),
  project_id: z.string().optional(),
  method: z.string().optional(),
  tool_name: z.string().optional(),
  outcome: requestOutcomeSchema.optional(),
  client_name: z.string().optional(),
  client_version: z.string().optional(),
  duration_ms: z.number().optional(),
  error_code: z.string().optional(),
  error_message: z.string().optional(),
});

export type WorkspaceSummary = z.infer<typeof workspaceSummarySchema>;
export type RegisteredAgent = z.infer<typeof registeredAgentSchema>;
export type AgentConnection = z.infer<typeof agentConnectionSchema>;
export type RequestOutcome = z.infer<typeof requestOutcomeSchema>;
export type ActivityEvent = z.infer<typeof activityEventSchema>;
export type ActivityPage = z.infer<typeof activityPageSchema>;
export type AgentSummary = z.infer<typeof agentSummarySchema>;
export type ObservatorySummary = z.infer<typeof observatorySummarySchema>;
export type SSEAgentEvent = z.infer<typeof sseAgentEventSchema>;

export interface ActivityQueryFilters {
  agentId?: string;
  connectionId?: string;
  eventType?: string;
  toolName?: string;
  outcome?: string;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
}

function buildQuery(filters: ActivityQueryFilters): string {
  const params = new URLSearchParams();
  if (filters.agentId) params.set("agent_id", filters.agentId);
  if (filters.connectionId) params.set("connection_id", filters.connectionId);
  if (filters.eventType) params.set("event_type", filters.eventType);
  if (filters.toolName) params.set("tool_name", filters.toolName);
  if (filters.outcome) params.set("outcome", filters.outcome);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.cursor) params.set("cursor", filters.cursor);
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const observatoryApi = {
  listWorkspaces: (options?: RequestOptions) =>
    apiRequest("GET", "/workspaces", z.array(workspaceSummarySchema), undefined, options),

  listAgents: (workspaceId: string, options?: RequestOptions) =>
    apiRequest(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/agents`,
      z.array(registeredAgentSchema),
      undefined,
      options,
    ),

  getSummary: (workspaceId: string, options?: RequestOptions) =>
    apiRequest(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/observatory/summary`,
      observatorySummarySchema,
      undefined,
      options,
    ),

  listWorkspaceActivity: (
    workspaceId: string,
    filters: ActivityQueryFilters = {},
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/observatory/activity${buildQuery(filters)}`,
      activityPageSchema,
      undefined,
      options,
    ),

  listAgentConnections: (
    workspaceId: string,
    agentId: string,
    limit = 50,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/agents/${encodeURIComponent(agentId)}/connections?limit=${limit}`,
      z.array(agentConnectionSchema),
      undefined,
      options,
    ),

  listAgentActivity: (
    workspaceId: string,
    agentId: string,
    filters: ActivityQueryFilters = {},
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/agents/${encodeURIComponent(agentId)}/activity${buildQuery(filters)}`,
      activityPageSchema,
      undefined,
      options,
    ),

  getAgentSummary: (workspaceId: string, agentId: string, options?: RequestOptions) =>
    apiRequest(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/agents/${encodeURIComponent(agentId)}/summary`,
      agentSummarySchema,
      undefined,
      options,
    ),
};
