import { create } from "zustand";

export type DashboardTab =
  | "dashboard"
  | "context-spaces"
  | "directives"
  | "workspaces"
  | "overview"
  | "observatory"
  | "usage"
  | "billing"
  | "profile"
  | "sessions"
  | "inspector"
  | "settings";

export interface ApiLogEntry {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  status: number;
  ok: boolean;
  durationMs: number;
  requestId: string;
  payload: unknown;
}

interface InspectorState {
  activeTab: DashboardTab;
  logs: ApiLogEntry[];
  setActiveTab: (tab: DashboardTab) => void;
  addLog: (entry: Omit<ApiLogEntry, "id" | "timestamp">) => void;
  clearLogs: () => void;
}

const MAX_LOGS = 25;

export const useInspectorStore = create<InspectorState>((set) => ({
  activeTab: "dashboard",
  logs: [],
  setActiveTab: (activeTab) => set({ activeTab }),
  addLog: (entry) =>
    set((state) => ({
      logs: [
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...state.logs,
      ].slice(0, MAX_LOGS),
    })),
  clearLogs: () => set({ logs: [] }),
}));
