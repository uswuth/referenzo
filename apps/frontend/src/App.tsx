import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  Code2,
  Database,
  Laptop,
  LogOut,
  Palette,
  Radio,
  Settings,
  UserCircle,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AuthPage } from "@/features/auth/AuthPage";
import { DesktopAuthControl } from "@/features/desktop-auth/DesktopAuthControl";
import { DesktopConsentPage } from "@/features/desktop-auth/DesktopConsentPage";
import { InspectorPanel } from "@/features/InspectorPanel";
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

const STYLE_GUIDE_PATH = "/dev/style-guide";

const LazyStyleGuidePage = import.meta.env.DEV
  ? lazy(() =>
      import("@/features/style-guide/StyleGuidePage").then((mod) => ({
        default: mod.StyleGuidePage,
      })),
    )
  : null;

const NAV_ITEMS: Array<{
  id: DashboardTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "observatory", label: "Observatory", icon: Radio },
  { id: "profile", label: "Profile", icon: UserCircle },
  { id: "sessions", label: "Sessions", icon: Laptop },
  { id: "inspector", label: "API Inspector", icon: Code2 },
  { id: "settings", label: "Settings", icon: Settings },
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
    if (!isSiteRoute(pathname)) {
      applyAppearanceToDocument(appearance);
    }
  }, [appearance, pathname]);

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

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => api.getMyProfile({ signal }),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

  const platformQuery = useQuery({
    queryKey: ["platform-info"],
    queryFn: getPlatformInfo,
    staleTime: Number.POSITIVE_INFINITY,
  });

  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: api.getHealth,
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

  if (import.meta.env.DEV && LazyStyleGuidePage && pathname === STYLE_GUIDE_PATH) {
    return (
      <div className="min-h-screen bg-[var(--rfz-surface-app)] p-6 text-[var(--rfz-fg)] sm:p-8">
        <div className="mx-auto mb-6 flex max-w-6xl items-center justify-between">
          <Button variant="secondary" size="sm" onClick={() => navigate("/")}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Referenzo
          </Button>
          <Badge variant="info">DEV ONLY · {STYLE_GUIDE_PATH}</Badge>
        </div>
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl py-12 font-mono text-xs text-[var(--rfz-fg-muted)]">
              Loading Referenzo Style Guide…
            </div>
          }
        >
          <LazyStyleGuidePage />
        </Suspense>
      </div>
    );
  }

  if (isSiteRoute(pathname)) {
    return <SiteShell pathname={pathname} onNavigate={navigate} />;
  }

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--rfz-surface-app)] font-mono text-xs text-[var(--rfz-fg-muted)]">
        Checking session…
      </div>
    );
  }

  if (!meQuery.data) {
    if (isDesktopAuthAvailable()) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--rfz-surface-app)] p-6">
          <div className="w-full max-w-sm space-y-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-[var(--rfz-radius-md)] bg-[var(--rfz-primary)] text-lg font-bold text-[var(--rfz-primary-fg)]">
                R
              </div>
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-[var(--rfz-fg)]">
                  Welcome to Referenzo
                </h1>
                <p className="text-xs text-[var(--rfz-fg-muted)]">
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
    <div className="flex min-h-screen bg-[var(--rfz-surface-app)] text-[var(--rfz-fg)]">
      <aside className="rfz-mica-workspace flex w-60 shrink-0 flex-col border-r border-[var(--rfz-border)] p-4">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-[var(--rfz-radius-md)] bg-[var(--rfz-primary)] text-sm font-bold text-[var(--rfz-primary-fg)]">
            R
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-[var(--rfz-fg)]">
              Referenzo
            </p>
            <p className="truncate text-xs text-[var(--rfz-fg-muted)]">{meQuery.data.display_name}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (activeTab !== id) {
                    cancelPendingRequests();
                    setActiveTab(id);
                  }
                }}
                className={`flex w-full items-center gap-2.5 rounded-[var(--rfz-radius-md)] px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-[var(--rfz-selection)] font-medium text-[var(--rfz-fg)]"
                    : "text-[var(--rfz-fg-muted)] hover:bg-[var(--rfz-surface-elevated)] hover:text-[var(--rfz-fg)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </nav>

        {import.meta.env.DEV ? (
          <div className="mb-3 border-t border-[var(--rfz-border)] pt-3">
            <button
              type="button"
              onClick={() => navigate(STYLE_GUIDE_PATH)}
              className="flex w-full items-center justify-between rounded-[var(--rfz-radius-md)] px-3 py-2 text-xs text-[var(--rfz-fg-muted)] transition-colors hover:bg-[var(--rfz-surface-elevated)] hover:text-[var(--rfz-fg)]"
            >
              <span className="flex items-center gap-2">
                <Palette className="h-3.5 w-3.5 text-[var(--rfz-primary)]" />
                UI Style Guide
              </span>
              <span className="font-mono text-[10px] text-[var(--rfz-fg-subtle)]">DEV</span>
            </button>
          </div>
        ) : null}

        <div className="space-y-2 border-t border-[var(--rfz-border)] pt-4 text-xs">
          <DesktopAuthControl compact />
          <div className="flex items-center justify-between px-2">
            <span className="text-[var(--rfz-fg-muted)]">Backend</span>
            <Badge variant={backendOnline ? "success" : "destructive"}>
              {backendOnline ? "OK" : "Down"}
            </Badge>
          </div>
          <div className="flex items-center justify-between px-2">
            <span className="flex items-center gap-1 text-[var(--rfz-fg-muted)]">
              <Database className="h-3 w-3" /> DB
            </span>
            <Badge variant={dbOnline ? "success" : "destructive"}>
              {dbOnline ? "OK" : "Down"}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2 w-full justify-start"
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-x-hidden overflow-y-auto p-6 sm:p-8">
        {activeTab === "settings" ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-[var(--rfz-fg)]">Settings</h2>
              <p className="text-sm text-[var(--rfz-fg-muted)]">
                Global application preferences and design-system controls.
              </p>
            </div>
            <AppearanceSettingsPanel />
          </div>
        ) : null}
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
    </div>
  );
}
