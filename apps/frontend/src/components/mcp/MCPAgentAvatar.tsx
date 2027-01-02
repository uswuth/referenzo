import { type ComponentProps, useState } from "react";
import { MiniAgentAvatar } from "@/assets/mcp-agents/fallback/MiniAgentAvatar";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  type AvatarSize,
} from "@/components/ui/avatar";
import {
  type MCPClientIdentity,
  resolveMCPIdentity,
  selectFallbackVariant,
} from "@/lib/mcpIdentity";
import { cn } from "@/lib/utils";
import { useAppearanceStore } from "@/store/useAppearanceStore";

export type MCPAvatarSize = AvatarSize;

export interface MCPAgentAvatarProps extends Omit<ComponentProps<typeof Avatar>, "children" | "size"> {
  client: MCPClientIdentity;
  size?: MCPAvatarSize;
}

/**
 * Reusable MCP agent avatar built on the M3 Expressive Avatar primitive (headless Radix behavior).
 * Resolves icons dynamically via client metadata -> local catalog manifest ->
 * animated MiniAgentAvatar fallback. Never injects untrusted SVG markup.
 */
export function MCPAgentAvatar({
  client,
  size = "md",
  className,
  ...props
}: MCPAgentAvatarProps) {
  const theme = useAppearanceStore((s) => s.theme);
  const reducedMotion = useAppearanceStore((s) => s.reducedMotion);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const resolved = resolveMCPIdentity(client, theme);
  const showImage =
    !resolved.useFallbackAvatar &&
    Boolean(resolved.iconSrc) &&
    failedSrc !== resolved.iconSrc;

  const fallbackVariant = selectFallbackVariant(client.id || resolved.displayName);

  return (
    <Avatar
      size={size}
      data-slot="mcp-agent-avatar"
      data-identity-source={showImage ? resolved.identitySource : "fallback"}
      className={cn("align-middle", className)}
      {...props}
    >
      {showImage && resolved.iconSrc ? (
        <AvatarImage
          src={resolved.iconSrc}
          alt={resolved.displayName}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoadingStatusChange={(status) => {
            if (status === "error") {
              setFailedSrc(resolved.iconSrc ?? null);
            }
          }}
          className="p-1"
        />
      ) : null}
      <AvatarFallback delayMs={0} className="p-0.5">
        <MiniAgentAvatar
          variant={fallbackVariant}
          animated={!reducedMotion}
          label={resolved.displayName}
        />
      </AvatarFallback>
    </Avatar>
  );
}
