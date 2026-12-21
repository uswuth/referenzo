export {
  FALLBACK_CLIENT_LABEL,
  clearMCPIdentityCache,
  getCatalogManifest,
  isSafeIconSrc,
  isValidSvgContent,
  matchCatalogEntry,
  normalizeMCPClient,
  resolveMCPIdentity,
  sanitizeSvgMarkup,
  type MCPCatalogEntry,
  type MCPClientIcon,
  type MCPClientIdentity,
  type MCPConnectionStatus,
  type MCPIdentitySource,
  type RawMCPClientMetadata,
  type ResolvedMCPIdentity,
} from "@/lib/mcpIdentity";
export { MCPAgentAvatar, type MCPAgentAvatarProps, type MCPAvatarSize } from "./MCPAgentAvatar";
export {
  MCPAgentAvatarGroup,
  type MCPAgentAvatarGroupProps,
  type MCPAgentGroupItem,
} from "./MCPAgentAvatarGroup";
export { MCPAgentProfile, type MCPAgentProfileProps } from "./MCPAgentProfile";
export { MCPAgentStatus, type MCPAgentStatusProps } from "./MCPAgentStatus";
