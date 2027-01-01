import { lazy, Suspense, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { ContextSpacesPage } from "@/features/context-spaces";
import type { ContextSpace } from "@/types/api/contextSpaces";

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

type ContextSpaceSurface = "directives" | "assets" | "proposals" | "verification";

interface ActiveSurface {
  kind: ContextSpaceSurface;
  space: ContextSpace;
}

export interface ContextSpacesWorkspaceProps {
  onOpenCanvas: (space: ContextSpace, focusNodeId?: string) => void;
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

export function ContextSpacesWorkspace({ onOpenCanvas }: ContextSpacesWorkspaceProps) {
  const [surface, setSurface] = useState<ActiveSurface | null>(null);
  const closeSurface = () => setSurface(null);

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
              setSurface(null);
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

  return (
    <ContextSpacesPage
      onOpenCanvas={onOpenCanvas}
      onOpenDirectives={(space) => setSurface({ kind: "directives", space })}
      onOpenAssets={(space) => setSurface({ kind: "assets", space })}
      onOpenProposals={(space) => setSurface({ kind: "proposals", space })}
      onOpenVerification={(space) => setSurface({ kind: "verification", space })}
    />
  );
}
