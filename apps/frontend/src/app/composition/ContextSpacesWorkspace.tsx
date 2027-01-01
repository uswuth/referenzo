import { lazy, Suspense, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  ContextSpaceDetailPanel,
  ContextSpaceFormDialog,
  ContextSpacesPage,
} from "@/features/context-spaces";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useContextSpaceMutations } from "@/hooks/context-spaces/useContextSpaces";
import { formatApiError } from "@/lib/api";
import type { ContextSpace, CreateContextSpaceInput } from "@/types/api/contextSpaces";

const LazyDirectivesPage = lazy(() =>
  import("@/features/directives").then((m) => ({ default: m.DirectivesPage })),
);
const LazyAssetsPage = lazy(() =>
  import("@/features/assets").then((m) => ({ default: m.AssetsPage })),
);
const LazyProposalsPage = lazy(() =>
  import("@/features/proposals").then((m) => ({ default: m.ProposalsPage })),
);
const LazyVerificationPage = lazy(() =>
  import("@/features/verification").then((m) => ({ default: m.VerificationPage })),
);

export type ContextSpaceSurface = "directives" | "assets" | "proposals" | "verification";

export interface ActiveContextSpaceSurface {
  kind: ContextSpaceSurface;
  space: ContextSpace;
}

export interface ContextSpacesWorkspaceProps {
  onOpenCanvas: (space: ContextSpace, focusNodeId?: string) => void;
  onOpenWorkspaces?: () => void;
  /** Optional controlled selected Context Space (dedicated SPA view) owned by URL state in App. */
  selectedSpace?: ContextSpace | null;
  onSelectSpace?: (space: ContextSpace | null) => void;
  /** Optional controlled surface owned by URL state in App. */
  activeSurface?: ActiveContextSpaceSurface | null;
  /** Label shown while resolving a deep-linked Context Space from the URL. */
  pendingSurfaceLabel?: string | null;
  onSurfaceChange?: (surface: ActiveContextSpaceSurface | null) => void;
}

function SurfaceLoading({ label }: { label: string }) {
  return (
    <Card>
      <CardContent className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
        Loading {label}…
      </CardContent>
    </Card>
  );
}

function ContextSpaceDetailView({
  space,
  onBack,
  onUpdateSpace,
  onOpenCanvas,
  onOpenSurface,
}: {
  space: ContextSpace;
  onBack: () => void;
  onUpdateSpace: (next: ContextSpace) => void;
  onOpenCanvas: (space: ContextSpace) => void;
  onOpenSurface: (next: ActiveContextSpaceSurface) => void;
}) {
  const [editSpace, setEditSpace] = useState<ContextSpace | null>(null);
  const [archiveSpace, setArchiveSpace] = useState<ContextSpace | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const { updateMutation, archiveMutation, restoreMutation } = useContextSpaceMutations(
    space.workspace_id,
  );
  const anyBusy =
    updateMutation.isPending || archiveMutation.isPending || restoreMutation.isPending;

  const handleEditSubmit = (values: CreateContextSpaceInput) => {
    if (!editSpace) return;
    setMutationError(null);
    updateMutation.mutate(
      { spaceId: editSpace.id, values },
      {
        onSuccess: (updated) => {
          setMutationError(null);
          setEditSpace(null);
          onUpdateSpace(updated);
        },
        onError: (err) => setMutationError(formatApiError(err)),
      },
    );
  };

  return (
    <>
      <ContextSpaceDetailPanel
        space={space}
        busy={anyBusy}
        onBack={onBack}
        onOpenGraph={(target) => onOpenCanvas(target)}
        onOpenDirectives={(target) => onOpenSurface({ kind: "directives", space: target })}
        onOpenAssets={(target) => onOpenSurface({ kind: "assets", space: target })}
        onOpenProposals={(target) => onOpenSurface({ kind: "proposals", space: target })}
        onOpenVerification={(target) => onOpenSurface({ kind: "verification", space: target })}
        onEdit={(target) => {
          setMutationError(null);
          setEditSpace(target);
        }}
        onArchive={(target) => {
          setMutationError(null);
          setArchiveSpace(target);
        }}
        onRestore={(target) => {
          setMutationError(null);
          restoreMutation.mutate(target.id, {
            onSuccess: (restored) => {
              setMutationError(null);
              onUpdateSpace(restored);
            },
            onError: (err) => setMutationError(formatApiError(err)),
          });
        }}
      />

      <ContextSpaceFormDialog
        open={Boolean(editSpace)}
        mode="edit"
        initialSpace={editSpace}
        pending={updateMutation.isPending}
        errorMessage={mutationError}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setEditSpace(null);
          }
        }}
        onSubmit={handleEditSubmit}
      />

      <Dialog
        open={Boolean(archiveSpace)}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setArchiveSpace(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Archive Context Space?</DialogTitle>
            <DialogDescription>
              {archiveSpace
                ? `"${archiveSpace.name}" and its Context Graph will be hidden from active lists. You can restore it anytime by selecting "All (incl. archived)".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {mutationError ? (
            <div
              role="alert"
              className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
            >
              {mutationError}
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={archiveMutation.isPending}
              onClick={() => setArchiveSpace(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={archiveMutation.isPending}
              onClick={() => {
                if (archiveSpace) {
                  archiveMutation.mutate(archiveSpace.id, {
                    onSuccess: () => {
                      setMutationError(null);
                      setArchiveSpace(null);
                      onBack();
                    },
                    onError: (err) => setMutationError(formatApiError(err)),
                  });
                }
              }}
            >
              {archiveMutation.isPending ? "Archiving…" : "Archive Space"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ContextSpacesWorkspace({
  onOpenCanvas,
  onOpenWorkspaces,
  selectedSpace: controlledSpace,
  onSelectSpace,
  activeSurface,
  pendingSurfaceLabel = null,
  onSurfaceChange,
}: ContextSpacesWorkspaceProps) {
  const [localSpace, setLocalSpace] = useState<ContextSpace | null>(null);
  const [localSurface, setLocalSurface] = useState<ActiveContextSpaceSurface | null>(null);

  const isSpaceControlled = controlledSpace !== undefined;
  const isSurfaceControlled = activeSurface !== undefined;
  const detailSpace = isSpaceControlled ? controlledSpace : localSpace;
  const surface = isSurfaceControlled ? activeSurface : localSurface;

  const openSpaceDetail = (space: ContextSpace) => {
    if (isSpaceControlled) {
      onSelectSpace?.(space);
    } else {
      setLocalSpace(space);
    }
  };

  const closeSpaceDetail = () => {
    if (isSpaceControlled) {
      onSelectSpace?.(null);
    } else {
      setLocalSpace(null);
    }
  };

  const openSurface = (next: ActiveContextSpaceSurface) => {
    if (isSurfaceControlled) {
      onSurfaceChange?.(next);
    } else {
      setLocalSurface(next);
    }
  };

  const closeSurface = () => {
    if (isSurfaceControlled) {
      onSurfaceChange?.(null);
    } else {
      setLocalSurface(null);
    }
  };

  if (pendingSurfaceLabel && !surface && !detailSpace) {
    return (
      <div className="mx-auto max-w-6xl">
        <SurfaceLoading label={pendingSurfaceLabel} />
      </div>
    );
  }

  if (surface?.kind === "directives") {
    const { space } = surface;
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense fallback={<SurfaceLoading label="Directives" />}>
          <LazyDirectivesPage
            workspaceId={space.workspace_id}
            space={space}
            onBack={closeSurface}
            onOpenGraph={(focusNodeId) => {
              if (!isSurfaceControlled) setLocalSurface(null);
              onOpenCanvas(space, focusNodeId);
            }}
          />
        </Suspense>
      </div>
    );
  }

  if (surface?.kind === "assets") {
    const { space } = surface;
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense fallback={<SurfaceLoading label="Assets" />}>
          <LazyAssetsPage
            workspaceId={space.workspace_id}
            space={space}
            onBack={closeSurface}
          />
        </Suspense>
      </div>
    );
  }

  if (surface?.kind === "proposals") {
    const { space } = surface;
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense fallback={<SurfaceLoading label="Proposals" />}>
          <LazyProposalsPage
            workspaceId={space.workspace_id}
            space={space}
            onBack={closeSurface}
          />
        </Suspense>
      </div>
    );
  }

  if (surface?.kind === "verification") {
    const { space } = surface;
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense fallback={<SurfaceLoading label="Verification" />}>
          <LazyVerificationPage
            workspaceId={space.workspace_id}
            space={space}
            onBack={closeSurface}
          />
        </Suspense>
      </div>
    );
  }

  if (detailSpace) {
    return (
      <ContextSpaceDetailView
        space={detailSpace}
        onBack={closeSpaceDetail}
        onUpdateSpace={openSpaceDetail}
        onOpenCanvas={onOpenCanvas}
        onOpenSurface={openSurface}
      />
    );
  }

  return (
    <ContextSpacesPage
      onSelectSpace={openSpaceDetail}
      onOpenCanvas={onOpenCanvas}
      onOpenWorkspaces={onOpenWorkspaces}
      onOpenDirectives={(space) => openSurface({ kind: "directives", space })}
      onOpenAssets={(space) => openSurface({ kind: "assets", space })}
      onOpenProposals={(space) => openSurface({ kind: "proposals", space })}
      onOpenVerification={(space) => openSurface({ kind: "verification", space })}
    />
  );
}
