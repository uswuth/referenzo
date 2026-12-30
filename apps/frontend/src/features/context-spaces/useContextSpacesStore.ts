import { create } from "zustand";

interface ContextSpacesUiState {
  selectedWorkspaceId: string;
  selectedSpaceId: string;
  includeArchived: boolean;
  searchQuery: string;
  setSelectedWorkspaceId: (workspaceId: string) => void;
  setSelectedSpaceId: (spaceId: string) => void;
  setIncludeArchived: (includeArchived: boolean) => void;
  setSearchQuery: (searchQuery: string) => void;
}

/**
 * UI-only selection and filter state for Context Spaces.
 * Server entities live strictly in TanStack Query (no duplication).
 */
export const useContextSpacesStore = create<ContextSpacesUiState>((set) => ({
  selectedWorkspaceId: "",
  selectedSpaceId: "",
  includeArchived: false,
  searchQuery: "",
  setSelectedWorkspaceId: (selectedWorkspaceId) =>
    set({ selectedWorkspaceId, selectedSpaceId: "" }),
  setSelectedSpaceId: (selectedSpaceId) => set({ selectedSpaceId }),
  setIncludeArchived: (includeArchived) => set({ includeArchived }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
}));
