import { create } from "zustand";
import type { VerificationState } from "@/types/api/verification";

export type VerificationViewTab = "queue" | "all";
export type VerificationStateFilter = "all" | VerificationState;

interface VerificationStateStore {
  activeTab: VerificationViewTab;
  stateFilter: VerificationStateFilter;
  nodeTypeFilter: string;
  searchQuery: string;
  selectedNodeId: string;
  setActiveTab: (tab: VerificationViewTab) => void;
  setStateFilter: (state: VerificationStateFilter) => void;
  setNodeTypeFilter: (nodeType: string) => void;
  setSearchQuery: (query: string) => void;
  setSelectedNodeId: (nodeId: string) => void;
  reset: () => void;
}

export const useVerificationStore = create<VerificationStateStore>((set) => ({
  activeTab: "queue",
  stateFilter: "all",
  nodeTypeFilter: "all",
  searchQuery: "",
  selectedNodeId: "",
  setActiveTab: (activeTab) => set({ activeTab, selectedNodeId: "" }),
  setStateFilter: (stateFilter) => set({ stateFilter }),
  setNodeTypeFilter: (nodeTypeFilter) => set({ nodeTypeFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  reset: () =>
    set({
      activeTab: "queue",
      stateFilter: "all",
      nodeTypeFilter: "all",
      searchQuery: "",
      selectedNodeId: "",
    }),
}));
