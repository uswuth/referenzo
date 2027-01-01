/* ==========================================================================
   Dashboard prototype harness — /prototypes/dashboard (auth-free preview).
   Wraps the shared DashboardPrototypeStage in the real app shell with mock
   data, so the variants can be reviewed without a signed-in session.
   Prototype-only surface.
   ========================================================================== */

import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/app/composition/DashboardShell";
import { ExpressiveButton, ExpressiveCard } from "@/components/expressive";
import type { DashboardTab } from "@/store/useInspectorStore";
import type { WorkspaceSummary } from "@/types/api/workspaces";
import { DashboardPrototypeStage } from "./DashboardPrototypeStage";
import {
  PROTOTYPE_METRICS,
  PROTOTYPE_SPACES,
  PROTOTYPE_TRACES,
  PROTOTYPE_WORKSPACES,
} from "./mockData";

const PROTOTYPE_USER = {
  displayName: "Azzze Ameen",
  email: "azzze@referenzo.dev",
};

export function PrototypeDashboard() {
  // Shell state (mock, local — keeps every shell control functional)
  const [shellTab, setShellTab] = useState<DashboardTab>("dashboard");
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(
    PROTOTYPE_WORKSPACES[0]?.id ?? "",
  );
  const [notice, setNotice] = useState<string | null>(null);

  const activeWorkspace: WorkspaceSummary | null =
    PROTOTYPE_WORKSPACES.find((ws) => ws.id === activeWorkspaceId) ??
    PROTOTYPE_WORKSPACES[0] ??
    null;

  const showNotice = useCallback((message: string) => {
    setNotice(message);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <>
      <DashboardShell
        activeTab={shellTab}
        displayName={PROTOTYPE_USER.displayName}
        email={PROTOTYPE_USER.email}
        workspaces={PROTOTYPE_WORKSPACES}
        activeWorkspaceId={activeWorkspace?.id ?? ""}
        backendOnline
        dbOnline
        onSelectTab={(tab) => setShellTab(tab)}
        onSelectWorkspace={(workspaceId) => setActiveWorkspaceId(workspaceId)}
        onCreateWorkspace={() =>
          showNotice("Workspace creation is disabled in this prototype.")
        }
        onSignOut={() => showNotice("Sign out is disabled in this prototype.")}
      >
        {shellTab === "dashboard" ? (
          <DashboardPrototypeStage
            variantProps={{
              displayName: PROTOTYPE_USER.displayName,
              workspace: activeWorkspace,
              spaces: PROTOTYPE_SPACES,
              traces: PROTOTYPE_TRACES,
              metrics: PROTOTYPE_METRICS,
            }}
          />
        ) : (
          <div className="mx-auto max-w-xl">
            <ExpressiveCard
              surface="low"
              radius="expressive"
              className="flex flex-col items-center gap-4 px-6 py-14 text-center"
            >
              <h1 className="m3-type-title-large font-bold text-[var(--md-sys-color-on-surface)]">
                This tab isn&rsquo;t part of the dashboard prototype
              </h1>
              <p className="m3-type-body-small max-w-sm text-[var(--md-sys-color-on-surface-variant)]">
                Only the Dashboard surface is being explored here. Use the
                floating picker to compare the variants, or head back.
              </p>
              <ExpressiveButton
                leadingIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => setShellTab("dashboard")}
              >
                Back to Dashboard
              </ExpressiveButton>
            </ExpressiveCard>
          </div>
        )}
      </DashboardShell>

      {/* Transient prototype notice chip */}
      {notice ? (
        <div
          role="status"
          className="pd-notice pd-fade-in m3-surface-glass m3-surface-glass--high m3-shape-badge border px-4 py-2 text-xs font-medium text-[var(--md-sys-color-on-surface)] shadow-[var(--md-sys-elevation-floating)]"
        >
          {notice}
        </div>
      ) : null}
    </>
  );
}
