import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  ContextSpacesWorkspace,
  type ActiveContextSpaceSurface,
  type ContextSpaceSurface,
} from "@/app/composition/ContextSpacesWorkspace";
import { DashboardShell } from "@/app/composition/DashboardShell";
import { AuthPage } from "@/features/auth/AuthPage";
import { DesktopAuthControl } from "@/features/desktop-auth/DesktopAuthControl";
import { DesktopConsentPage } from "@/features/desktop-auth/DesktopConsentPage";
import { WorkspaceFormDialog } from "@/features/context-spaces/WorkspaceFormDialog";
import { InspectorPanel } from "@/features/InspectorPanel";
import { NotFoundPage } from "@/features/not-found";
import { ObservatoryPage } from "@/features/observatory/ObservatoryPage";
import { OverviewPanel } from "@/features/OverviewPanel";
import { ProfilePage } from "@/features/profiles/ProfilePage";
import { SessionsPage } from "@/features/sessions/SessionsPage";
import { AppearanceSettingsPanel } from "@/features/settings/AppearanceSettingsPanel";
import { useContextSpacesListQuery } from "@/hooks/context-spaces/useContextSpaces";
import {
  useCreateWorkspaceMutation,
  useWorkspacesQuery,
} from "@/hooks/workspaces/useWorkspaces";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { api, cancelPendingRequests, formatApiError } from "@/lib/api";
import type { ContextSpace } from "@/types/api/contextSpaces";
import { DESKTOP_CONSENT_PATH } from "@/lib/desktopAuthApi";
import { isDesktopAuthAvailable } from "@/lib/desktopAuthBridge";
import { getPlatformInfo } from "@/lib/platform";
import { BillingPage } from "@/pages/billing/BillingPage";
import { ContextDirectivesNavPage } from "@/pages/directives/ContextDirectivesNavPage";
import { UsagePage } from "@/pages/usage/UsagePage";
import { WorkspacesPage } from "@/pages/workspaces/WorkspacesPage";
import { PrototypeDashboard } from "@/prototypes/dashboard/PrototypeDashboard";
import { VariantBloom } from "@/prototypes/dashboard/VariantBloom";
import {
  PROTOTYPE_METRICS,
  PROTOTYPE_SPACES,
  PROTOTYPE_TRACES,
} from "@/prototypes/dashboard/mockData";
import { isSiteRoute, SiteShell } from "@/site/shared/SiteShell";
import { applyAppearanceToDocument, useAppearanceStore } from "@/store/useAppearanceStore";
import { useInspectorStore, type DashboardTab } from "@/store/useInspectorStore";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";

const CANVAS_ROUTE = "/app/canvas";
const PROTOTYPE_DASHBOARD_PATH = "/prototypes/dashboard";
const SURFACE_LABELS: Record<ContextSpaceSurface, string> = {
  directives: "Directives",
  assets: "Assets",
  proposals: "Proposals",
  verification: "Verification",
};

function isContextSpaceSurface(value: string | null): value is ContextSpaceSurface {
  return (
    value === "directives" ||
    value === "assets" ||
    value === "proposals" ||
    value === "verification"
  );
}

function isCanvasTarget(path: string): boolean {
  return path === CANVAS_ROUTE || path.startsWith(`${CANVAS_ROUTE}?`);
}

const LazyCanvasRoute = lazy(() =>
  import("@/app/composition/CanvasRoute").then((m) => ({ default: m.CanvasRoute })),
);

export default function App() {
  const queryClient = useQueryClient();
  const activeTab = useInspectorStore((state) => state.activeTab);
  const setActiveTab = useInspectorStore((state) => state.setActiveTab);
  const selectedWorkspaceId = useWorkspaceSelectionStore((state) => state.selectedWorkspaceId);
  const selectedSpaceId = useWorkspaceSelectionStore((state) => state.selectedSpaceId);
  const setSelectedWorkspaceId = useWorkspaceSelectionStore((state) => state.setSelectedWorkspaceId);
  const setSelectedSpaceId = useWorkspaceSelectionStore((state) => state.setSelectedSpaceId);
  const appearance = useAppearanceStore();

  const [locationPath, setLocationPath] = useState(() =>
    typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : "/",
  );
  const [pendingCanvasFocusNodeId, setPendingCanvasFocusNodeId] = useState<string | null>(null);
  const [cachedSurfaceSpace, setCachedSurfaceSpace] = useState<ContextSpace | null>(null);
  const [workspaceDialogOpen, setWorkspaceDialogOpen] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const queryIndex = locationPath.indexOf("?");
  const pathname = queryIndex >= 0 ? locationPath.slice(0, queryIndex) : locationPath;
  const search = queryIndex >= 0 ? locationPath.slice(queryIndex) : "";
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const onCanvasRoute = normalizedPath === CANVAS_ROUTE;
  const appParams = normalizedPath === "/app" ? new URLSearchParams(search) : null;
  const rawSurface = appParams?.get("surface") ?? null;
  const urlSurfaceKind = isContextSpaceSurface(rawSurface) ? rawSurface : null;
  const urlWorkspaceId = appParams?.get("workspace") ?? "";
  const urlSpaceId = appParams?.get("space") ?? "";
  const hasUrlSpace = Boolean(urlWorkspaceId && urlSpaceId);
  const hasUrlSurface = Boolean(urlSurfaceKind && urlWorkspaceId && urlSpaceId);
  const prevHasUrlSpaceRef = useRef(hasUrlSpace);
  const workspaceSwitcherRef = useRef<HTMLButtonElement | null>(null);
  useSmoothScroll(isSiteRoute(normalizedPath));

  useEffect(() => {
    prevHasUrlSpaceRef.current = hasUrlSpace;
  }, [hasUrlSpace]);

  useEffect(() => {
    applyAppearanceToDocument(appearance);
  }, [appearance]);

  useEffect(() => {
    const onPopState = () => {
      const nextPath = `${window.location.pathname}${window.location.search}`;
      const nextParams = new URLSearchParams(window.location.search);
      const nextHasSpace =
        window.location.pathname === "/app" &&
        Boolean(nextParams.get("workspace") && nextParams.get("space"));
      if (prevHasUrlSpaceRef.current && !nextHasSpace && window.location.pathname === "/app") {
        setActiveTab("context-spaces");
      }
      setLocationPath(nextPath);
      if (!isCanvasTarget(nextPath)) {
        setPendingCanvasFocusNodeId(null);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [setActiveTab]);

  const navigate = (nextPath: string) => {
    if (typeof window === "undefined") return;
    const currentPath = `${window.location.pathname}${window.location.search}`;
    if (currentPath !== nextPath) {
      if (!isCanvasTarget(nextPath)) {
        setPendingCanvasFocusNodeId(null);
      }
      cancelPendingRequests();
      window.history.pushState({}, "", nextPath);
      setLocationPath(nextPath);
    }
  };

  const replaceLocation = useCallback((nextPath: string) => {
    if (typeof window === "undefined") return;
    const currentPath = `${window.location.pathname}${window.location.search}`;
    if (currentPath !== nextPath) {
      window.history.replaceState({}, "", nextPath);
      setLocationPath(nextPath);
    }
  }, []);

  const selectTab = (id: DashboardTab) => {
    if (normalizedPath === "/app" && search) {
      navigate("/app");
    }
    if (activeTab !== id) {
      cancelPendingRequests();
      setActiveTab(id);
    }
  };

  const handleSelectSpace = (space: ContextSpace | null) => {
    if (space) {
      setCachedSurfaceSpace(space);
      setSelectedWorkspaceId(space.workspace_id);
      setSelectedSpaceId(space.id);
      setActiveTab("context-spaces");
      const params = new URLSearchParams({
        workspace: space.workspace_id,
        space: space.id,
      });
      navigate(`/app?${params.toString()}`);
    } else {
      setCachedSurfaceSpace(null);
      setActiveTab("context-spaces");
      navigate("/app");
    }
  };

  const handleSurfaceChange = (next: ActiveContextSpaceSurface | null) => {
    if (next) {
      setCachedSurfaceSpace(next.space);
      setSelectedWorkspaceId(next.space.workspace_id);
      setSelectedSpaceId(next.space.id);
      setActiveTab("context-spaces");
      const params = new URLSearchParams({
        workspace: next.space.workspace_id,
        space: next.space.id,
        surface: next.kind,
      });
      navigate(`/app?${params.toString()}`);
    } else if (hasUrlSpace) {
      setActiveTab("context-spaces");
      const params = new URLSearchParams({
        workspace: urlWorkspaceId,
        space: urlSpaceId,
      });
      navigate(`/app?${params.toString()}`);
    } else {
      setCachedSurfaceSpace(null);
      setActiveTab("context-spaces");
      navigate("/app");
    }
  };

  const openCanvas = (space?: ContextSpace, focusNodeId?: string) => {
    setPendingCanvasFocusNodeId(focusNodeId ?? null);
    const workspaceId = space?.workspace_id ?? selectedWorkspaceId;
    const spaceId = space?.id ?? selectedSpaceId;
    if (space) {
      setSelectedWorkspaceId(space.workspace_id);
      setSelectedSpaceId(space.id);
    }
    const params = new URLSearchParams();
    if (workspaceId) params.set("workspace", workspaceId);
    if (spaceId) params.set("space", spaceId);
    const query = params.toString();
    navigate(query ? `${CANVAS_ROUTE}?${query}` : CANVAS_ROUTE);
  };

  const handleCanvasTargetChange = useCallback(
    (workspaceId: string, spaceId: string) => {
      const params = new URLSearchParams({ workspace: workspaceId });
      if (spaceId) params.set("space", spaceId);
      replaceLocation(`${CANVAS_ROUTE}?${params.toString()}`);
    },
    [replaceLocation],
  );

  const handleCanvasFocusConsumed = useCallback(() => {
    setPendingCanvasFocusNodeId(null);
  }, []);

  const backToDashboard = () => {
    selectTab("context-spaces");
    navigate("/app");
  };

  const onSiteRoute = isSiteRoute(pathname);
  const isKnownRoute =
    onSiteRoute ||
    normalizedPath === "/app" ||
    onCanvasRoute ||
    normalizedPath === DESKTOP_CONSENT_PATH;

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => api.getMyProfile({ signal }),
    enabled: !onSiteRoute && isKnownRoute,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

  const platformQuery = useQuery({
    queryKey: ["platform-info"],
    queryFn: getPlatformInfo,
    enabled: !onSiteRoute && isKnownRoute,
    staleTime: Number.POSITIVE_INFINITY,
  });

  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: api.getHealth,
    enabled: !onSiteRoute && isKnownRoute,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const workspacesQuery = useWorkspacesQuery(
    !onSiteRoute && isKnownRoute && Boolean(meQuery.data),
  );
  const createWorkspaceMutation = useCreateWorkspaceMutation();
  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspace =
    workspaces.find((ws) => ws.id === selectedWorkspaceId) ?? workspaces[0] ?? null;
  const activeWorkspaceId = activeWorkspace?.id ?? "";

  // Authoritative reconciliation: resolve deleted/inaccessible workspace selection.
  const loadedWorkspaces = workspacesQuery.data;
  useEffect(() => {
    if (!loadedWorkspaces || !meQuery.data) return;
    if (selectedWorkspaceId && !loadedWorkspaces.some((ws) => ws.id === selectedWorkspaceId)) {
      setSelectedWorkspaceId(loadedWorkspaces[0]?.id ?? "");
    }
  }, [loadedWorkspaces, meQuery.data, selectedWorkspaceId, setSelectedWorkspaceId]);

  const urlSpacesQuery = useContextSpacesListQuery(
    hasUrlSpace && Boolean(meQuery.data) ? urlWorkspaceId : "",
    true,
  );

  const resolvedSpace = hasUrlSpace
    ? cachedSurfaceSpace?.id === urlSpaceId
      ? cachedSurfaceSpace
      : (urlSpacesQuery.data?.find((s) => s.id === urlSpaceId) ?? null)
    : null;

  const activeSurface: ActiveContextSpaceSurface | null =
    hasUrlSurface && urlSurfaceKind && resolvedSpace
      ? { kind: urlSurfaceKind, space: resolvedSpace }
      : null;

  const pendingSurfaceLabel =
    hasUrlSpace && !resolvedSpace && urlSpacesQuery.isLoading
      ? urlSurfaceKind
        ? SURFACE_LABELS[urlSurfaceKind]
        : "Context Space"
      : null;

  const effectiveTab: DashboardTab = hasUrlSpace ? "context-spaces" : activeTab;

  const logoutMutation = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["me"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });

  // Isolated design-prototype surface (dashboard variants). Auth-free by
  // design; no production code imports from src/prototypes.
  if (normalizedPath === PROTOTYPE_DASHBOARD_PATH) {
    return <PrototypeDashboard />;
  }

  if (!isKnownRoute) {
    return <NotFoundPage pathname={pathname} onNavigate={navigate} />;
  }

  if (onSiteRoute) {
    return <SiteShell pathname={pathname} onNavigate={navigate} />;
  }

  if (meQuery.isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-[var(--md-sys-color-surface)] font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]"
      >
        Checking session…
      </div>
    );
  }

  if (!meQuery.data) {
    if (isDesktopAuthAvailable()) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--md-sys-color-surface)] p-6">
          <div className="w-full max-w-sm space-y-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <div
                aria-hidden="true"
                className="flex h-12 w-12 items-center justify-center rounded-[var(--md-sys-shape-corner-large)] bg-[var(--md-sys-color-primary)] text-lg font-bold text-[var(--md-sys-color-on-primary)]"
              >
                R
              </div>
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
                  Welcome to Referenzo
                </h1>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  Sign in in your browser to enable Cloud Sync, MCP, and AI Agents.
                </p>
              </div>
            </div>
            <DesktopAuthControl />
          </div>
        </div>
      );
    }
    return <AuthPage />;
  }

  if (pathname === DESKTOP_CONSENT_PATH) {
    const transactionId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("transaction_id")
        : null;
    return (
      <DesktopConsentPage
        transactionId={transactionId}
        accountLabel={meQuery.data.email}
        onNavigateHome={() => navigate("/")}
      />
    );
  }

  if (onCanvasRoute) {
    const canvasParams = new URLSearchParams(search);
    return (
      <Suspense
        fallback={
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-screen items-center justify-center bg-[var(--md-sys-color-surface)] font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]"
          >
            Loading Canvas…
          </div>
        }
      >
        <LazyCanvasRoute
          workspaceId={canvasParams.get("workspace") ?? ""}
          spaceId={canvasParams.get("space") ?? ""}
          focusNodeId={pendingCanvasFocusNodeId ?? undefined}
          onFocusNodeConsumed={handleCanvasFocusConsumed}
          onSelectTarget={handleCanvasTargetChange}
          onBack={backToDashboard}
          onOpenProfile={() => {
            selectTab("profile");
            navigate("/app");
          }}
        />
      </Suspense>
    );
  }

  const backendOnline = Boolean(healthQuery.data && !healthQuery.error);
  const dbOnline = healthQuery.data?.database === "connected";

  return (
    <>
      <DashboardShell
        activeTab={effectiveTab}
        displayName={meQuery.data.display_name}
        email={meQuery.data.email}
        avatarUrl={meQuery.data.profile_image || undefined}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        backendOnline={backendOnline}
        dbOnline={dbOnline}
        desktopAuthSlot={isDesktopAuthAvailable() ? <DesktopAuthControl compact /> : undefined}
        onSelectTab={selectTab}
        onSelectWorkspace={(wsId) => {
          setSelectedWorkspaceId(wsId);
          setSelectedSpaceId("");
          void queryClient.invalidateQueries({ queryKey: ["context-spaces"] });
          if (normalizedPath === "/app" && search) {
            navigate("/app");
          }
        }}
        onCreateWorkspace={() => {
          setWorkspaceError(null);
          setWorkspaceDialogOpen(true);
        }}
        workspaceSwitcherRef={workspaceSwitcherRef}
        onSignOut={() => logoutMutation.mutate()}
      >
        {effectiveTab === "dashboard" ? (
          <VariantBloom
            displayName={meQuery.data.display_name}
            workspace={activeWorkspace}
            spaces={PROTOTYPE_SPACES}
            traces={PROTOTYPE_TRACES}
            metrics={PROTOTYPE_METRICS}
          />
        ) : null}
        {effectiveTab === "settings" ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
                Settings
              </h1>
              <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
                Global application preferences and Material 3 Expressive controls.
              </p>
            </div>
            <AppearanceSettingsPanel />
          </div>
        ) : null}
        {effectiveTab === "context-spaces" ? (
          <ContextSpacesWorkspace
            onOpenCanvas={openCanvas}
            onOpenWorkspaces={() => selectTab("workspaces")}
            selectedSpace={hasUrlSpace && !urlSurfaceKind ? resolvedSpace : null}
            onSelectSpace={handleSelectSpace}
            activeSurface={activeSurface}
            pendingSurfaceLabel={pendingSurfaceLabel}
            onSurfaceChange={handleSurfaceChange}
          />
        ) : null}
        {effectiveTab === "directives" ? (
          <ContextDirectivesNavPage
            onOpenCanvas={openCanvas}
            onOpenContextSpaces={() => selectTab("context-spaces")}
          />
        ) : null}
        {effectiveTab === "workspaces" ? (
          <WorkspacesPage
            onSelectWorkspace={() => selectTab("context-spaces")}
          />
        ) : null}
        {effectiveTab === "usage" ? (
          <UsagePage onOpenActivity={() => selectTab("observatory")} />
        ) : null}
        {effectiveTab === "billing" ? (
          <BillingPage
            onOpenUsage={() => selectTab("usage")}
            onOpenActivity={() => selectTab("observatory")}
            onOpenWorkspaces={() => selectTab("workspaces")}
          />
        ) : null}
        {effectiveTab === "overview" ? (
          <div className="mx-auto max-w-5xl">
            <OverviewPanel
              health={healthQuery.data}
              healthError={healthQuery.error instanceof Error ? healthQuery.error : null}
              platformInfo={platformQuery.data}
            />
          </div>
        ) : null}
        {effectiveTab === "observatory" ? <ObservatoryPage /> : null}
        {effectiveTab === "profile" ? (
          <div className="mx-auto max-w-3xl">
            <ProfilePage
              account={meQuery.data}
              onOpenWorkspaces={() => selectTab("workspaces")}
            />
          </div>
        ) : null}
        {effectiveTab === "sessions" ? (
          <div className="mx-auto max-w-3xl">
            <SessionsPage />
          </div>
        ) : null}
        {effectiveTab === "inspector" ? (
          <div className="mx-auto max-w-5xl">
            <InspectorPanel />
          </div>
        ) : null}
      </DashboardShell>

      <WorkspaceFormDialog
        open={workspaceDialogOpen}
        pending={createWorkspaceMutation.isPending}
        errorMessage={workspaceError}
        returnFocusRef={workspaceSwitcherRef}
        onOpenChange={(open) => {
          if (!open) {
            setWorkspaceError(null);
            setWorkspaceDialogOpen(false);
          }
        }}
        onSubmit={(values) => {
          setWorkspaceError(null);
          createWorkspaceMutation.mutate(values, {
            onSuccess: (created) => {
              setWorkspaceError(null);
              setWorkspaceDialogOpen(false);
              setSelectedWorkspaceId(created.id);
              setSelectedSpaceId("");
              selectTab("context-spaces");
            },
            onError: (err) => setWorkspaceError(formatApiError(err)),
          });
        }}
      />
    </>
  );
}
