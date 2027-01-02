import {
  Activity,
  Building2,
  Check,
  ChevronDown,
  Code2,
  CreditCard,
  Database,
  FolderKanban,
  Gauge,
  Globe,
  Laptop,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  Server,
  Settings,
  UserCircle,
} from "lucide-react";
import type { ComponentType, ReactNode, RefObject } from "react";
import {
  ExpressiveBadge,
  ExpressiveMenu,
  ExpressiveMenuItem,
  ExpressiveMenuLabel,
  ExpressiveMenuSeparator,
  ExpressiveTooltip,
} from "@/components/expressive";
import type { DashboardTab } from "@/store/useInspectorStore";
import type { WorkspaceSummary } from "@/types/api/workspaces";

interface NavItem {
  id: DashboardTab;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { id: "context-spaces", label: "Context Spaces", shortLabel: "Spaces", icon: FolderKanban },
  { id: "directives", label: "Context Directives", shortLabel: "Directives", icon: Layers },
  { id: "observatory", label: "MCP Observatory", shortLabel: "Activity", icon: Activity },
];

const SECONDARY_NAV_ITEMS: NavItem[] = [
  { id: "usage", label: "Usage", shortLabel: "Usage", icon: Gauge },
  { id: "billing", label: "Plans", shortLabel: "Plans", icon: CreditCard },
  { id: "settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

const TAB_TITLES: Record<DashboardTab, { title: string; subtitle?: string }> = {
  dashboard: { title: "Dashboard" },
  "context-spaces": { title: "Context Spaces" },
  directives: { title: "Context Directives", subtitle: "Rules & Master Nodes" },
  workspaces: { title: "Workspaces", subtitle: "Workspace management" },
  observatory: { title: "MCP Observatory", subtitle: "Agent activity & MCP events" },
  usage: { title: "Usage", subtitle: "MCP & AI usage telemetry" },
  billing: { title: "Plans", subtitle: "Subscription plans" },
  profile: { title: "Profile", subtitle: "Account" },
  settings: { title: "Settings", subtitle: "Preferences" },
  sessions: { title: "Security & Sessions", subtitle: "Account" },
  inspector: { title: "API Inspector", subtitle: "Developer Tools" },
  overview: { title: "System Status", subtitle: "Developer Tools" },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function UserAvatar({
  displayName,
  avatarUrl,
}: {
  displayName: string;
  avatarUrl?: string;
}) {
  return (
    <span className="m3-shape-button inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden bg-[var(--md-sys-color-primary-container)] text-xs font-bold text-[var(--md-sys-color-on-primary-container)]">
      {avatarUrl ? (
        <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
      ) : (
        getInitials(displayName)
      )}
    </span>
  );
}

export interface DashboardShellProps {
  activeTab: DashboardTab;
  displayName: string;
  email: string;
  avatarUrl?: string;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string;
  backendOnline: boolean;
  dbOnline: boolean;
  desktopAuthSlot?: ReactNode;
  workspaceSwitcherRef?: RefObject<HTMLButtonElement | null>;
  onSelectTab: (tab: DashboardTab) => void;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

/**
 * Custom Material 3 Expressive application shell (R3).
 * Uses native M3 Expressive components and tokens.
 * Adaptive rail: collapsed 80px on tablet (md), expanded 240px on desktop (lg+).
 */
export function DashboardShell({
  activeTab,
  displayName,
  email,
  avatarUrl,
  workspaces,
  activeWorkspaceId,
  backendOnline,
  dbOnline,
  desktopAuthSlot,
  workspaceSwitcherRef,
  onSelectTab,
  onSelectWorkspace,
  onCreateWorkspace,
  onSignOut,
  children,
}: DashboardShellProps) {
  const currentMeta = TAB_TITLES[activeTab];
  const systemDegraded = !backendOnline || !dbOnline;
  const activeWorkspace =
    workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  const renderAccountMenu = (align: "start" | "end") => (
    <ExpressiveMenu
      align={align}
      widthClassName="w-64"
      trigger={({ toggle, ...aria }) => (
        <button
          type="button"
          aria-label="Open account menu"
          onClick={toggle}
          className="m3-interactive m3-shape-nav-item flex w-full cursor-pointer items-center justify-between gap-2 p-1.5 pr-2.5 text-left"
          {...aria}
        >
          <span className="relative z-10 flex min-w-0 items-center gap-2.5">
            <UserAvatar displayName={displayName} avatarUrl={avatarUrl} />
            <span className="hidden min-w-0 lg:block">
              <span className="block truncate text-sm font-semibold leading-tight text-[var(--md-sys-color-on-surface)]">
                {displayName}
              </span>
              <span className="block truncate text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                Referenzo
              </span>
            </span>
          </span>
          <ChevronDown
            className="relative z-10 h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-3 py-2">
            <p className="truncate text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
              {displayName}
            </p>
            <p className="truncate text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {email}
            </p>
          </div>
          <ExpressiveMenuSeparator />
          <ExpressiveMenuItem
            icon={<UserCircle className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("profile");
            }}
          >
            Profile
          </ExpressiveMenuItem>
          <ExpressiveMenuItem
            icon={<Building2 className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("workspaces");
            }}
          >
            Workspaces
          </ExpressiveMenuItem>
          <ExpressiveMenuItem
            icon={<Gauge className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("usage");
            }}
          >
            Usage
          </ExpressiveMenuItem>
          <ExpressiveMenuItem
            icon={<CreditCard className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("billing");
            }}
          >
            Plans
          </ExpressiveMenuItem>
          <ExpressiveMenuItem
            icon={<Settings className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("settings");
            }}
          >
            Settings
          </ExpressiveMenuItem>
          <ExpressiveMenuItem
            icon={<Laptop className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("sessions");
            }}
          >
            Security &amp; Sessions
          </ExpressiveMenuItem>

          <ExpressiveMenuSeparator />
          <ExpressiveMenuLabel>Developer Tools</ExpressiveMenuLabel>
          <ExpressiveMenuItem
            icon={<Code2 className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("inspector");
            }}
          >
            API Inspector
          </ExpressiveMenuItem>
          <ExpressiveMenuItem
            icon={<Server className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSelectTab("overview");
            }}
          >
            System Status
          </ExpressiveMenuItem>

          <div className="m3-shape-chip mt-1.5 space-y-1 bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Backend</span>
              <ExpressiveBadge tone={backendOnline ? "success" : "error"}>
                {backendOnline ? "OK" : "Down"}
              </ExpressiveBadge>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-[var(--md-sys-color-on-surface-variant)]">
                <Database className="h-3 w-3" aria-hidden="true" />
                Database
              </span>
              <ExpressiveBadge tone={dbOnline ? "success" : "error"}>
                {dbOnline ? "OK" : "Down"}
              </ExpressiveBadge>
            </div>
          </div>

          {desktopAuthSlot ? (
            <>
              <ExpressiveMenuSeparator />
              <div className="px-1 py-0.5">{desktopAuthSlot}</div>
            </>
          ) : null}

          <ExpressiveMenuSeparator />
          <ExpressiveMenuItem
            danger
            icon={<LogOut className="h-3.5 w-3.5" />}
            onSelect={() => {
              close();
              onSignOut();
            }}
          >
            Sign Out
          </ExpressiveMenuItem>
        </>
      )}
    </ExpressiveMenu>
  );

  const renderExpandedNavItem = ({ id, label, icon: Icon }: NavItem) => {
    const active = activeTab === id;
    return (
      <button
        key={`expanded-${id}`}
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={() => onSelectTab(id)}
        className={`m3-interactive m3-shape-nav-item hidden h-10 w-full cursor-pointer items-center gap-3 px-3.5 text-sm lg:flex ${
          active
            ? "bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]"
            : "font-medium text-[var(--md-sys-color-on-surface-variant)]"
        }`}
      >
        <Icon className="relative z-10 h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span className="relative z-10 truncate">{label}</span>
      </button>
    );
  };

  const renderRailNavItem = ({ id, label, shortLabel, icon: Icon }: NavItem) => {
    const active = activeTab === id;
    return (
      <button
        key={`rail-${id}`}
        type="button"
        aria-label={label}
        aria-current={active ? "page" : undefined}
        onClick={() => onSelectTab(id)}
        className="group m3-focus-ring flex flex-col items-center justify-center gap-1 rounded-[var(--md-sys-shape-corner-large)] py-1 text-center lg:hidden"
      >
        <span
          className={`m3-shape-nav-indicator flex h-8 w-14 items-center justify-center transition-colors duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] ${
            active
              ? "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
              : "text-[var(--md-sys-color-on-surface-variant)] group-hover:bg-[var(--md-sys-color-surface-container-high)] group-hover:text-[var(--md-sys-color-on-surface)]"
          }`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span
          className={`max-w-[68px] truncate text-[11px] leading-tight ${
            active
              ? "font-semibold text-[var(--md-sys-color-on-surface)]"
              : "font-medium text-[var(--md-sys-color-on-surface-variant)]"
          }`}
        >
          {shortLabel}
        </span>
      </button>
    );
  };

  return (
    <div className="flex min-h-dvh max-w-full overflow-x-clip bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)]">
      {/* Adaptive M3 Expressive Navigation Rail */}
      <aside
        aria-label="Workspace navigation"
        className="hidden shrink-0 flex-col bg-[var(--md-sys-color-surface-container-low)] md:sticky md:top-0 md:flex md:h-dvh md:w-[var(--rfz-rail-width)] md:items-center md:overflow-y-auto md:px-2 md:py-4 lg:w-[var(--rfz-sidebar-width)] lg:items-stretch lg:px-3.5"
      >
        {/* Account Menu (Expanded Rail) */}
        <div className="mb-3 hidden lg:block">{renderAccountMenu("start")}</div>

        {/* Workspace Switcher (Expanded Rail) */}
        <div className="mb-5 hidden lg:block">
          <ExpressiveMenu
            align="start"
            widthClassName="w-60"
            trigger={({ toggle, ...aria }) => (
              <button
                ref={workspaceSwitcherRef}
                type="button"
                aria-label="Switch or manage workspace"
                onClick={toggle}
                className="m3-interactive m3-shape-nav-item flex w-full cursor-pointer items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-2.5 text-left active:scale-[0.98]"
                {...aria}
              >
                <span className="relative z-10 flex min-w-0 items-center gap-2">
                  <Building2
                    className="h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-primary)]"
                    aria-hidden="true"
                  />
                  <span className="truncate text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                    {activeWorkspace?.name ?? "Select workspace"}
                  </span>
                </span>
                <ChevronDown
                  className="relative z-10 h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
                  aria-hidden="true"
                />
              </button>
            )}
          >
            {(close) => (
              <>
                <ExpressiveMenuLabel>Switch Workspace</ExpressiveMenuLabel>
                {workspaces.length === 0 ? (
                  <p className="px-3 py-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    No workspaces yet
                  </p>
                ) : (
                  workspaces.map((ws) => {
                    const isActive = ws.id === (activeWorkspace?.id ?? "");
                    return (
                      <ExpressiveMenuItem
                        key={ws.id}
                        trailing={
                          isActive ? (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]"
                              aria-hidden="true"
                            />
                          ) : null
                        }
                        onSelect={() => {
                          close();
                          onSelectWorkspace(ws.id);
                        }}
                      >
                        {ws.name}
                      </ExpressiveMenuItem>
                    );
                  })
                )}
                <ExpressiveMenuSeparator />
                <ExpressiveMenuItem
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onSelect={() => {
                    close();
                    onCreateWorkspace();
                  }}
                >
                  Create workspace
                </ExpressiveMenuItem>
                <ExpressiveMenuItem
                  icon={<Building2 className="h-3.5 w-3.5" />}
                  onSelect={() => {
                    close();
                    onSelectTab("workspaces");
                  }}
                >
                  Manage workspaces
                </ExpressiveMenuItem>
              </>
            )}
          </ExpressiveMenu>
        </div>

        {/* Brand mark on Collapsed Tablet Rail */}
        <div className="mb-4 flex items-center justify-center lg:hidden">
          <div
            aria-hidden="true"
            className="m3-shape-card flex h-10 w-10 items-center justify-center bg-[var(--md-sys-color-primary)] text-sm font-bold text-[var(--md-sys-color-on-primary)]"
          >
            R
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-2 lg:gap-1">
          <p className="m3-type-label-small mb-1 hidden px-3 uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] lg:block">
            Workspace
          </p>

          {PRIMARY_NAV_ITEMS.map(renderRailNavItem)}
          {PRIMARY_NAV_ITEMS.map(renderExpandedNavItem)}

          {/* Community — Disabled with Coming soon tooltip */}
          <ExpressiveTooltip content="Coming soon" side="right" className="hidden lg:inline-flex">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="m3-shape-nav-item flex h-10 w-full cursor-not-allowed items-center justify-between gap-2 px-3.5 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)] opacity-55"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Globe className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">Community</span>
              </span>
              <ExpressiveBadge tone="neutral">Soon</ExpressiveBadge>
            </button>
          </ExpressiveTooltip>

          <ExpressiveTooltip content="Coming soon" side="right" className="justify-center lg:hidden">
            <button
              type="button"
              disabled
              aria-disabled="true"
              aria-label="Community (Coming soon)"
              className="flex cursor-not-allowed flex-col items-center justify-center gap-1 py-1 opacity-55"
            >
              <span className="m3-shape-nav-indicator flex h-8 w-14 items-center justify-center text-[var(--md-sys-color-on-surface-variant)]">
                <Globe className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="max-w-[68px] truncate text-[11px] font-medium leading-tight text-[var(--md-sys-color-on-surface-variant)]">
                Community
              </span>
            </button>
          </ExpressiveTooltip>

          <div className="my-2 hidden border-t border-[var(--md-sys-color-outline-variant)]/50 lg:block" />

          <p className="m3-type-label-small mb-1 hidden px-3 uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] lg:block">
            Account
          </p>

          {SECONDARY_NAV_ITEMS.map(renderRailNavItem)}
          {SECONDARY_NAV_ITEMS.map(renderExpandedNavItem)}
        </nav>

        {systemDegraded ? (
          <div className="mt-3 hidden px-2 lg:block">
            <ExpressiveBadge tone="error" className="w-full justify-center">
              {!backendOnline ? "API Offline" : "DB Disconnected"}
            </ExpressiveBadge>
          </div>
        ) : null}
      </aside>

      {/* Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="m3-surface-glass m3-surface-glass--low sticky top-0 z-[var(--md-sys-z-sticky)] flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-6 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="min-w-0">
              <p className="m3-type-title-small truncate text-[var(--md-sys-color-on-surface)]">
                {currentMeta.title}
              </p>
              {currentMeta.subtitle ? (
                <p className="truncate text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {currentMeta.subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {systemDegraded ? (
              <ExpressiveBadge tone="error">
                {!backendOnline ? "API Down" : "DB Down"}
              </ExpressiveBadge>
            ) : null}
            <div className="w-fit">{renderAccountMenu("end")}</div>
          </div>
        </header>

        <main className="flex-1 overflow-x-clip p-5 sm:p-7 lg:px-10 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
