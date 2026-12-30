import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Code2,
  Database,
  FolderKanban,
  Laptop,
  LogOut,
  Radio,
  Settings,
  UserCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AuthPage } from "@/features/auth/AuthPage";
import { ContextSpacesPage } from "@/features/context-spaces";
import { DesktopAuthControl } from "@/features/desktop-auth/DesktopAuthControl";
import { DesktopConsentPage } from "@/features/desktop-auth/DesktopConsentPage";
import { InspectorPanel } from "@/features/InspectorPanel";
import { NotFoundPage } from "@/features/not-found";
import { ObservatoryPage } from "@/features/observatory/ObservatoryPage";
import { OverviewPanel } from "@/features/OverviewPanel";
import { ProfilePage } from "@/features/profiles/ProfilePage";
import { SessionsPage } from "@/features/sessions/SessionsPage";
import { AppearanceSettingsPanel } from "@/features/settings/AppearanceSettingsPanel";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { api, cancelPendingRequests } from "@/lib/api";
import { DESKTOP_CONSENT_PATH } from "@/lib/desktopAuthApi";
import { isDesktopAuthAvailable } from "@/lib/desktopAuthBridge";
import { getPlatformInfo } from "@/lib/platform";
import { isSiteRoute, SiteShell } from "@/site/shared/SiteShell";
import { applyAppearanceToDocument, useAppearanceStore } from "@/store/useAppearanceStore";
import { useInspectorStore, type DashboardTab } from "@/store/useInspectorStore";

const NAV_ITEMS: Array<{
  id: DashboardTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "context-spaces", label: "Context Spaces", shortLabel: "Spaces", icon: FolderKanban },
  { id: "overview", label: "Overview", shortLabel: "Home", icon: Activity },
  { id: "observatory", label: "Observatory", shortLabel: "Agents", icon: Radio },
  { id: "profile", label: "Profile", shortLabel: "Profile", icon: UserCircle },
  { id: "sessions", label: "Sessions", shortLabel: "Sessions", icon: Laptop },
  { id: "inspector", label: "API Inspector", shortLabel: "API", icon: Code2 },
  { id: "settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

export default function App() {
  const queryClient = useQueryClient();
  const activeTab = useInspectorStore((state) => state.activeTab);
  const setActiveTab = useInspectorStore((state) => state.setActiveTab);
  const appearance = useAppearanceStore();
  useSmoothScroll();

  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname : "/",
  );

  useEffect(() => {
    applyAppearanceToDocument(appearance);
  }, [appearance]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (nextPath: string) => {
    if (typeof window !== "undefined" && window.location.pathname !== nextPath) {
      cancelPendingRequests();
      window.history.pushState({}, "", nextPath);
      setPathname(nextPath);
    }
  };

  const selectTab = (id: DashboardTab) => {
    if (activeTab !== id) {
      cancelPendingRequests();
      setActiveTab(id);
    }
  };

  const onSiteRoute = isSiteRoute(pathname);
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const isKnownRoute =
    onSiteRoute || normalizedPath === "/app" || normalizedPath === DESKTOP_CONSENT_PATH;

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
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const logoutMutation = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["me"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });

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

  const backendOnline = Boolean(healthQuery.data && !healthQuery.error);
  const dbOnline = healthQuery.data?.database === "connected";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] md:flex-row">
      {/* Compact Top App Bar (< md) */}
      <header className="m3-surface-glass m3-surface-glass--low sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 py-3 md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] bg-[var(--md-sys-color-primary)] text-sm font-bold text-[var(--md-sys-color-on-primary)]"
          >
            R
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-[var(--md-sys-color-on-surface)]">
              Referenzo
            </p>
            <p className="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {meQuery.data.display_name}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant={backendOnline ? "success" : "destructive"}>
            {backendOnline ? "API OK" : "API Down"}
          </Badge>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sign Out"
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      {/* Expanded / Medium M3 Navigation Drawer (>= md) */}
      <aside className="m3-surface-glass m3-surface-glass--low hidden w-60 shrink-0 flex-col border-r p-3 md:flex lg:w-64">
        <div className="mb-5 flex items-center gap-3 px-2.5 pt-1">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] bg-[var(--md-sys-color-primary)] text-sm font-bold text-[var(--md-sys-color-on-primary)]"
          >
            R
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-[var(--md-sys-color-on-surface)]">
              Referenzo
            </p>
            <p className="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {meQuery.data.display_name}
            </p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => selectTab(id)}
                className={`flex h-11 w-full items-center gap-3 rounded-[var(--md-sys-shape-corner-full)] px-4 text-sm transition-[background-color,color] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                  active
                    ? "bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]"
                    : "font-medium text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[var(--md-sys-color-outline-variant)] pt-3 text-xs">
          <DesktopAuthControl compact />
          <div className="flex items-center justify-between px-3">
            <span className="text-[var(--md-sys-color-on-surface-variant)]">Backend</span>
            <Badge variant={backendOnline ? "success" : "destructive"}>
              {backendOnline ? "OK" : "Down"}
            </Badge>
          </div>
          <div className="flex items-center justify-between px-3">
            <span className="flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)]">
              <Database className="h-3.5 w-3.5" aria-hidden="true" /> DB
            </span>
            <Badge variant={dbOnline ? "success" : "destructive"}>
              {dbOnline ? "OK" : "Down"}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 w-full justify-start px-3"
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Surface */}
      <main className="flex-1 overflow-x-hidden overflow-y-auto p-4 pb-24 sm:p-6 md:pb-8 lg:p-8">
        {activeTab === "settings" ? (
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
        {activeTab === "context-spaces" ? <ContextSpacesPage /> : null}
        {activeTab === "overview" ? (
          <div className="mx-auto max-w-5xl">
            <OverviewPanel
              health={healthQuery.data}
              healthLoading={healthQuery.isFetching}
              healthError={healthQuery.error instanceof Error ? healthQuery.error : null}
              platformInfo={platformQuery.data}
              onRefresh={() => void healthQuery.refetch()}
            />
          </div>
        ) : null}
        {activeTab === "observatory" ? <ObservatoryPage /> : null}
        {activeTab === "profile" ? (
          <div className="mx-auto max-w-3xl">
            <ProfilePage account={meQuery.data} />
          </div>
        ) : null}
        {activeTab === "sessions" ? (
          <div className="mx-auto max-w-3xl">
            <SessionsPage />
          </div>
        ) : null}
        {activeTab === "inspector" ? (
          <div className="mx-auto max-w-5xl">
            <InspectorPanel />
          </div>
        ) : null}
      </main>

      {/* Compact Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Mobile primary navigation"
        className="m3-surface-glass m3-surface-glass--high fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t px-1 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map(({ id, shortLabel, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-current={active ? "page" : undefined}
              onClick={() => selectTab(id)}
              className="flex min-w-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-[var(--md-sys-shape-corner-medium)] px-1 py-1 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-[var(--md-sys-shape-corner-full)] transition-colors duration-[var(--md-sys-motion-duration-short)] ${
                  active
                    ? "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                    : "text-[var(--md-sys-color-on-surface-variant)]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span
                className={`truncate ${
                  active ? "font-semibold text-[var(--md-sys-color-on-surface)]" : ""
                }`}
              >
                {shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
