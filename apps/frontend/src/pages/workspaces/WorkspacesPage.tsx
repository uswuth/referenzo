import { AlertCircle, Building2, Check, Plus } from "lucide-react";
import { useRef, useState } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveEmptyState,
  ExpressiveJumpLink,
} from "@/components/expressive";
import { WorkspaceFormDialog } from "@/features/context-spaces/WorkspaceFormDialog";
import {
  useCreateWorkspaceMutation,
  useWorkspacesQuery,
} from "@/hooks/workspaces/useWorkspaces";
import { formatApiError } from "@/lib/api";
import { animateEntranceStagger, useGSAP } from "@/lib/motion";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";

function getWorkspaceMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "WS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export interface WorkspacesPageProps {
  onSelectWorkspace?: (workspaceId: string) => void;
}

export function WorkspacesPage({ onSelectWorkspace }: WorkspacesPageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedWorkspaceId = useWorkspaceSelectionStore((s) => s.selectedWorkspaceId);
  const setSelectedWorkspaceId = useWorkspaceSelectionStore((s) => s.setSelectedWorkspaceId);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const workspacesQuery = useWorkspacesQuery();
  const createWorkspaceMutation = useCreateWorkspaceMutation();

  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspace =
    workspaces.find((ws) => ws.id === selectedWorkspaceId) ?? workspaces[0] ?? null;

  const handleActivate = (workspaceId: string) => {
    setSelectedWorkspaceId(workspaceId);
    onSelectWorkspace?.(workspaceId);
  };

  useGSAP(
    () => {
      if (!containerRef.current || workspaces.length === 0) return;
      const items = containerRef.current.querySelectorAll("[data-ws-reveal]");
      if (items.length > 0) {
        animateEntranceStagger(items, { y: 14, stagger: 0.04 });
      }
    },
    { scope: containerRef, dependencies: [workspaces.length] },
  );

  return (
    <div ref={containerRef} className="mx-auto max-w-6xl space-y-8">
      {/* Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <ExpressiveBadge tone="primary">Organization</ExpressiveBadge>
          <h1 className="m3-type-display-medium text-[var(--md-sys-color-on-surface)]">
            Workspaces
          </h1>
          <p className="m3-type-body-medium max-w-xl text-[var(--md-sys-color-on-surface-variant)]">
            Each workspace isolates its own Context Spaces, directives, and connected agents.
          </p>
        </div>

        <ExpressiveButton
          size="lg"
          shape="pill"
          variant="filled"
          leadingIcon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setCreateError(null);
            setCreateOpen(true);
          }}
        >
          New Workspace
        </ExpressiveButton>
      </div>

      {workspacesQuery.isLoading ? (
        <div className="m3-surface-low m3-shape-card-expressive py-14 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
          Loading workspaces…
        </div>
      ) : workspacesQuery.isError ? (
        <div
          role="alert"
          className="m3-shape-card flex flex-wrap items-center justify-between gap-3 bg-[var(--md-sys-color-error-container)] px-5 py-4 text-sm text-[var(--md-sys-color-on-error-container)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {formatApiError(workspacesQuery.error)}
          </span>
          <ExpressiveButton variant="tonal" size="sm" onClick={() => void workspacesQuery.refetch()}>
            Retry
          </ExpressiveButton>
        </div>
      ) : workspaces.length === 0 ? (
        <ExpressiveEmptyState
          variant="spaces"
          icon={<Building2 className="h-7 w-7" />}
          title="No workspaces yet"
          description="Create your first workspace to organize Context Spaces, directives, and agent activity."
          action={
            <ExpressiveButton
              size="lg"
              leadingIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              Create Workspace
            </ExpressiveButton>
          }
        />
      ) : (
        <div className="m3-comp-split">
          {/* Primary Workspace List */}
          <div className="space-y-3">
            {workspaces.map((ws) => {
              const isActive = ws.id === (activeWorkspace?.id ?? "");
              return (
                <ExpressiveCard
                  key={ws.id}
                  data-ws-reveal
                  surface={isActive ? "high" : "low"}
                  radius="expressive"
                  interactive={!isActive}
                  onClick={!isActive ? () => handleActivate(ws.id) : undefined}
                  className={`flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between ${
                    isActive ? "ring-2 ring-[var(--md-sys-color-primary)]/60" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <span
                      aria-hidden="true"
                      className={`m3-shape-card flex h-12 w-12 shrink-0 items-center justify-center text-sm font-extrabold tracking-tight ${
                        isActive
                          ? "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                          : "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                      }`}
                    >
                      {getWorkspaceMonogram(ws.name)}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="m3-type-title-medium truncate text-[var(--md-sys-color-on-surface)]">
                          {ws.name}
                        </h2>
                        <ExpressiveBadge tone="neutral" className="capitalize">
                          {ws.my_role}
                        </ExpressiveBadge>
                      </div>
                      <p className="m3-type-body-small truncate text-[var(--md-sys-color-on-surface-variant)]">
                        {ws.description || "Shared workspace for context and agent delivery."}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end">
                    {isActive ? (
                      <ExpressiveBadge tone="success">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Active
                      </ExpressiveBadge>
                    ) : (
                      <ExpressiveButton
                        variant="tonal"
                        size="sm"
                        shape="squircle"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleActivate(ws.id);
                        }}
                      >
                        Switch
                      </ExpressiveButton>
                    )}
                  </div>
                </ExpressiveCard>
              );
            })}
          </div>

          {/* Contextual Summary Panel */}
          <aside className="m3-comp-group">
            <div className="px-2 pt-1">
              <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                Active Workspace
              </span>
            </div>

            {activeWorkspace ? (
              <>
                <div className="m3-comp-group__item space-y-1">
                  <p className="m3-type-title-medium text-[var(--md-sys-color-on-surface)]">
                    {activeWorkspace.name}
                  </p>
                  <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                    {activeWorkspace.description || "Active organizational boundary."}
                  </p>
                </div>

                <div className="m3-comp-group__item flex items-center justify-between text-xs">
                  <span className="text-[var(--md-sys-color-on-surface-variant)]">Your role</span>
                  <ExpressiveBadge tone="primary" className="capitalize">
                    {activeWorkspace.my_role}
                  </ExpressiveBadge>
                </div>

                <div className="m3-comp-group__item flex items-center justify-between text-xs">
                  <span className="text-[var(--md-sys-color-on-surface-variant)]">Total workspaces</span>
                  <span className="m3-type-title-small m3-type-numeric text-[var(--md-sys-color-on-surface)]">
                    {workspaces.length}
                  </span>
                </div>

                <div className="px-2 pt-2">
                  <ExpressiveJumpLink
                    affordance="circle-to-squircle"
                    tone="primary"
                    onClick={() => handleActivate(activeWorkspace.id)}
                  >
                    Open Context Spaces
                  </ExpressiveJumpLink>
                </div>
              </>
            ) : null}
          </aside>
        </div>
      )}

      <WorkspaceFormDialog
        open={createOpen}
        pending={createWorkspaceMutation.isPending}
        errorMessage={createError}
        onOpenChange={(open) => {
          if (!open) {
            setCreateError(null);
            setCreateOpen(false);
          }
        }}
        onSubmit={(values) => {
          setCreateError(null);
          createWorkspaceMutation.mutate(values, {
            onSuccess: (created) => {
              setCreateError(null);
              setCreateOpen(false);
              setSelectedWorkspaceId(created.id);
            },
            onError: (err) => setCreateError(formatApiError(err)),
          });
        }}
      />
    </div>
  );
}
