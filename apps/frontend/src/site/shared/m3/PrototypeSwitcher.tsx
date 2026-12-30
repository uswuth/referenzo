import { Globe, LayoutGrid, Moon, Sun } from "lucide-react";

export type PrototypeRoute = "/proto-1" | "/proto-2" | "/proto-3" | "/proto-4";
export type M3ThemeMode = "light" | "dark";
export type M3SeedName = "violet" | "terracotta" | "cobalt" | "emerald";

const TABS: Array<{ path: PrototypeRoute; short: string; label: string }> = [
  { path: "/proto-1", short: "01", label: "Editorial" },
  { path: "/proto-2", short: "02", label: "Spatial" },
  { path: "/proto-3", short: "03", label: "Bento" },
  { path: "/proto-4", short: "04", label: "Story" },
];

interface PrototypeSwitcherProps {
  currentPath: PrototypeRoute;
  theme: M3ThemeMode;
  onNavigate: (path: string) => void;
  onToggleTheme: () => void;
}

export function PrototypeSwitcher({
  currentPath,
  theme,
  onNavigate,
  onToggleTheme,
}: PrototypeSwitcherProps) {
  return (
    <nav className="m3-switcher" aria-label="Prototype switcher">
      {TABS.map((tab) => (
        <button
          key={tab.path}
          type="button"
          className="m3-switcher__tab"
          data-active={currentPath === tab.path}
          onClick={() => onNavigate(tab.path)}
          aria-current={currentPath === tab.path ? "page" : undefined}
        >
          <span>{tab.short}</span>
          <span className="m3-switcher__label-long">{tab.label}</span>
        </button>
      ))}
      <span className="m3-switcher__divider" aria-hidden="true" />
      <button
        type="button"
        className="m3-switcher__icon-btn"
        onClick={onToggleTheme}
        aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
      >
        {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
      </button>
      <button
        type="button"
        className="m3-switcher__icon-btn"
        onClick={() => onNavigate("/site-1")}
        aria-label="Back to Referenzo product site prototypes"
        title="Back to Referenzo product site prototypes"
      >
        <Globe size={16} />
      </button>
      <button
        type="button"
        className="m3-switcher__icon-btn"
        onClick={() => onNavigate("/app")}
        aria-label="Open Referenzo workspace"
        title="Open Referenzo workspace"
      >
        <LayoutGrid size={16} />
      </button>
    </nav>
  );
}
