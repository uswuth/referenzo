import { Check, Copy, Info, KeyRound, Server, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RegisteredAgent } from "@/lib/observatoryApi";
import {
  buildGenericMcpConfig,
  DEFAULT_MCP_CREDENTIAL_PLACEHOLDER,
  formatGenericMcpConfigJson,
  getMcpEndpointUrl,
} from "./mcpConfig";

interface ObservatoryConnectionSectionProps {
  agents: RegisteredAgent[];
  activeConnections: number;
}

export function ObservatoryConnectionSection({
  agents,
  activeConnections,
}: ObservatoryConnectionSectionProps) {
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const configTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endpointTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (configTimerRef.current) clearTimeout(configTimerRef.current);
      if (endpointTimerRef.current) clearTimeout(endpointTimerRef.current);
    };
  }, []);

  const endpointUrl = useMemo(() => getMcpEndpointUrl(), []);
  const config = useMemo(
    () => buildGenericMcpConfig(endpointUrl, DEFAULT_MCP_CREDENTIAL_PLACEHOLDER),
    [endpointUrl],
  );
  const configJson = useMemo(
    () => formatGenericMcpConfigJson(endpointUrl, DEFAULT_MCP_CREDENTIAL_PLACEHOLDER),
    [endpointUrl],
  );

  const validCredentialCount = useMemo(
    () => agents.filter((agent) => agent.credential_valid).length,
    [agents],
  );

  const copyText = async (
    text: string,
    setFlag: (val: boolean) => void,
    timerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>,
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setFlag(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  return (
    <section
      aria-label="MCP Connection Setup"
      className="rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-[var(--rfz-panel-padding)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Server className="h-4 w-4 text-[var(--rfz-primary)]" />
            <h3 className="text-sm font-semibold text-[var(--rfz-fg)]">
              MCP Connection Reference
            </h3>
            <Badge variant="default">Generic · Client-Agnostic</Badge>
          </div>
          <p className="text-xs text-[var(--rfz-fg-muted)]">
            Connect any compatible MCP client using Streamable HTTP and a workspace-scoped{" "}
            <span className="font-mono">rfz_mcp_*</span> credential.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant={copiedConfig ? "secondary" : "default"}
          onClick={() => void copyText(configJson, setCopiedConfig, configTimerRef)}
        >
          {copiedConfig ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--rfz-success)]" />
              Copied Configuration
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Configuration
            </>
          )}
        </Button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border-subtle)] bg-[var(--rfz-surface-secondary)] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-[var(--rfz-fg-subtle)]">
            Server Name
          </p>
          <p className="mt-0.5 text-xs font-medium text-[var(--rfz-fg)]">{config.server}</p>
        </div>

        <div className="rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border-subtle)] bg-[var(--rfz-surface-secondary)] px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] uppercase tracking-wide text-[var(--rfz-fg-subtle)]">
              MCP Endpoint
            </p>
            <button
              type="button"
              aria-label="Copy MCP endpoint URL"
              onClick={() => void copyText(endpointUrl, setCopiedEndpoint, endpointTimerRef)}
              className="rounded-[var(--rfz-radius-sm)] p-0.5 text-[var(--rfz-fg-subtle)] transition-colors hover:bg-[var(--rfz-surface-elevated)] hover:text-[var(--rfz-fg)]"
            >
              {copiedEndpoint ? (
                <Check className="h-3 w-3 text-[var(--rfz-success)]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          </div>
          <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--rfz-primary)]">
            {endpointUrl}
          </p>
        </div>

        <div className="rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border-subtle)] bg-[var(--rfz-surface-secondary)] px-3 py-2">
          <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-[var(--rfz-fg-subtle)]">
            <KeyRound className="h-3 w-3" /> Authentication
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--rfz-fg)]">
            Bearer (rfz_mcp_*)
          </p>
        </div>

        <div className="rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border-subtle)] bg-[var(--rfz-surface-secondary)] px-3 py-2">
          <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-[var(--rfz-fg-subtle)]">
            <ShieldCheck className="h-3 w-3" /> Credential Status
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <Badge variant={validCredentialCount > 0 ? "success" : "default"}>
              {validCredentialCount > 0
                ? `${validCredentialCount} valid`
                : "No valid credentials"}
            </Badge>
            <span className="font-mono text-[10px] text-[var(--rfz-fg-subtle)]">
              {activeConnections} connected
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-app)] px-3 py-2.5 font-mono text-[11px] leading-relaxed">
        <pre aria-label="Generic MCP connection configuration" className="m-0">
          <span className="text-[var(--rfz-fg-subtle)]">{"{\n"}</span>
          {"  "}
          <span className="text-[var(--rfz-primary)]">&quot;server&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: </span>
          <span className="text-[var(--rfz-success)]">&quot;{config.server}&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">{",\n"}</span>
          {"  "}
          <span className="text-[var(--rfz-primary)]">&quot;endpoint&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: </span>
          <span className="text-[var(--rfz-success)]">&quot;{config.endpoint}&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">{",\n"}</span>
          {"  "}
          <span className="text-[var(--rfz-primary)]">&quot;transport&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: </span>
          <span className="text-[var(--rfz-success)]">&quot;{config.transport}&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">{",\n"}</span>
          {"  "}
          <span className="text-[var(--rfz-primary)]">&quot;authentication&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: {"{\n"}</span>
          {"    "}
          <span className="text-[var(--rfz-primary)]">&quot;type&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: </span>
          <span className="text-[var(--rfz-success)]">&quot;{config.authentication.type}&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">{",\n"}</span>
          {"    "}
          <span className="text-[var(--rfz-primary)]">&quot;header&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: </span>
          <span className="text-[var(--rfz-success)]">&quot;{config.authentication.header}&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">{",\n"}</span>
          {"    "}
          <span className="text-[var(--rfz-primary)]">&quot;value&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: </span>
          <span className="text-[var(--rfz-warning)]">&quot;{config.authentication.value}&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">{",\n"}</span>
          {"    "}
          <span className="text-[var(--rfz-primary)]">&quot;alternativeHeader&quot;</span>
          <span className="text-[var(--rfz-fg-subtle)]">: </span>
          <span className="text-[var(--rfz-success)]">
            &quot;{config.authentication.alternativeHeader}&quot;
          </span>
          <span className="text-[var(--rfz-fg-subtle)]">{"\n  }\n}"}</span>
        </pre>
      </div>

      <div className="mt-2.5 flex items-start gap-2 rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border-subtle)] bg-[var(--rfz-surface-secondary)] px-3 py-2 text-[11px] text-[var(--rfz-fg-muted)]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--rfz-fg-subtle)]" />
        <p>
          This is a <strong className="font-medium text-[var(--rfz-fg)]">generic connection reference</strong>, not a universally pasteable configuration. MCP clients use different config formats — adapt the endpoint URL, Streamable HTTP transport, and <span className="font-mono">Authorization: Bearer &lt;token&gt;</span> header (or <span className="font-mono">X-MCP-Token</span>) to your client. Replace the placeholder with a newly issued or rotated <span className="font-mono">rfz_mcp_*</span> credential; stored secrets are never displayed or saved in browser storage. Copying this reference does not mark an agent as connected.
        </p>
      </div>
    </section>
  );
}
