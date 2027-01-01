import { AlertCircle, ArrowLeft, FolderKanban, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CanvasPage } from "@/features/context-graph";
import { useContextSpacesListQuery } from "@/hooks/context-spaces/useContextSpaces";
import { useWorkspacesQuery } from "@/hooks/workspaces/useWorkspaces";
import { formatApiError } from "@/lib/api";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";

export interface CanvasRouteProps {
  /** Workspace id from the canvas URL (optional; falls back to selection/first workspace). */
  workspaceId?: string;
  /** Context Space id from the canvas URL (optional; falls back to selection/first space). */
  spaceId?: string;
  /** One-shot focus request owned by the app composition layer. */
  focusNodeId?: string;
  onFocusNodeConsumed?: () => void;
  /** Called when the resolved workspace/space differs so the host can sync the URL. */
  onSelectTarget: (workspaceId: string, spaceId: string) => void;
  onBack: () => void;
  onOpenProfile?: () => void;
}

interface CanvasRouteStateProps {
  onBack: () => void;
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

function CanvasRouteState({ onBack, title, description, icon, action }: CanvasRouteStateProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)]">
      <header className="m3-surface-glass m3-surface-glass--low flex items-center border-b px-4 py-2.5">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Dashboard
        </Button>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        {icon}
        <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{title}</p>
        {description ? (
          <p className="max-w-md text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {description}
          </p>
        ) : null}
        {action}
      </main>
    </div>
  );
}

export function CanvasRoute({
  workspaceId = "",
  spaceId = "",
  focusNodeId,
  onFocusNodeConsumed,
  onSelectTarget,
  onBack,
  onOpenProfile,
}: CanvasRouteProps) {
  const selectedWorkspaceId = useWorkspaceSelectionStore((s) => s.selectedWorkspaceId);
  const selectedSpaceId = useWorkspaceSelectionStore((s) => s.selectedSpaceId);
  const setSelectedWorkspaceId = useWorkspaceSelectionStore((s) => s.setSelectedWorkspaceId);
  const setSelectedSpaceId = useWorkspaceSelectionStore((s) => s.setSelectedSpaceId);

  const workspacesQuery = useWorkspacesQuery();

  const workspaces = useMemo(() => workspacesQuery.data ?? [], [workspacesQuery.data]);
  const requestedWorkspaceId = workspaceId || selectedWorkspaceId;
  const activeWorkspaceId = workspaces.some((workspace) => workspace.id === requestedWorkspaceId)
    ? requestedWorkspaceId
    : (workspaces[0]?.id ?? "");

  const spacesQuery = useContextSpacesListQuery(activeWorkspaceId, true);

  const spaces = useMemo(() => spacesQuery.data ?? [], [spacesQuery.data]);
  const requestedSpaceId = spaceId || selectedSpaceId;
  const activeSpace = useMemo(() => {
    const requested = spaces.find((space) => space.id === requestedSpaceId);
    if (requested) return requested;
    return spaces.find((space) => space.status === "active") ?? spaces[0] ?? null;
  }, [requestedSpaceId, spaces]);

  useEffect(() => {
    if (!activeWorkspaceId || !activeSpace) return;
    if (activeWorkspaceId !== selectedWorkspaceId) {
      setSelectedWorkspaceId(activeWorkspaceId);
    }
    if (activeSpace.id !== selectedSpaceId) {
      setSelectedSpaceId(activeSpace.id);
    }
    if (workspaceId !== activeWorkspaceId || spaceId !== activeSpace.id) {
      onSelectTarget(activeWorkspaceId, activeSpace.id);
    }
  }, [
    activeSpace,
    activeWorkspaceId,
    onSelectTarget,
    selectedSpaceId,
    selectedWorkspaceId,
    setSelectedSpaceId,
    setSelectedWorkspaceId,
    spaceId,
    workspaceId,
  ]);

  const handleSelectTarget = useCallback(
    (nextWorkspaceId: string, nextSpaceId: string) => {
      if (nextWorkspaceId !== selectedWorkspaceId) {
        setSelectedWorkspaceId(nextWorkspaceId);
      }
      if (nextSpaceId && nextSpaceId !== selectedSpaceId) {
        setSelectedSpaceId(nextSpaceId);
      }
      onSelectTarget(nextWorkspaceId, nextSpaceId);
    },
    [
      onSelectTarget,
      selectedSpaceId,
      selectedWorkspaceId,
      setSelectedSpaceId,
      setSelectedWorkspaceId,
    ],
  );

  const isLoading =
    workspacesQuery.isLoading || (Boolean(activeWorkspaceId) && spacesQuery.isLoading);
  const error = workspacesQuery.error ?? spacesQuery.error;

  if (isLoading) {
    return (
      <CanvasRouteState
        onBack={onBack}
        title="Loading Context Graph canvas…"
        description="Resolving your workspace and Context Space."
      />
    );
  }

  if (error) {
    return (
      <CanvasRouteState
        onBack={onBack}
        title="Could not load the canvas"
        description={formatApiError(error)}
        icon={<AlertCircle className="h-8 w-8 text-[var(--md-sys-color-error)]" aria-hidden="true" />}
        action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              if (workspacesQuery.error) void workspacesQuery.refetch();
              if (spacesQuery.error) void spacesQuery.refetch();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        }
      />
    );
  }

  if (!activeWorkspaceId) {
    return (
      <CanvasRouteState
        onBack={onBack}
        title="No workspace yet"
        description="Create a workspace and a Context Space from the dashboard to open the canvas."
        icon={
          <FolderKanban
            className="h-8 w-8 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
        }
        action={
          <Button type="button" size="sm" onClick={onBack}>
            Back to Dashboard
          </Button>
        }
      />
    );
  }

  if (!activeSpace) {
    return (
      <CanvasRouteState
        onBack={onBack}
        title="No Context Space yet"
        description="Create a Context Space from the dashboard to initialize its Context Graph canvas."
        icon={
          <FolderKanban
            className="h-8 w-8 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
        }
        action={
          <Button type="button" size="sm" onClick={onBack}>
            Back to Dashboard
          </Button>
        }
      />
    );
  }

  return (
    <CanvasPage
      workspaceId={activeWorkspaceId}
      space={activeSpace}
      workspaces={workspaces}
      spaces={spaces}
      focusNodeId={focusNodeId}
      onFocusNodeConsumed={onFocusNodeConsumed}
      onSelectTarget={handleSelectTarget}
      onBack={onBack}
      onOpenProfile={onOpenProfile}
    />
  );
}
