import { create } from "zustand";

interface DirectivesUiState {
  selectedDirectiveId: string;
  includeArchived: boolean;
  searchQuery: string;
  setSelectedDirectiveId: (id: string) => void;
  setIncludeArchived: (include: boolean) => void;
  setSearchQuery: (query: string) => void;
  reset: () => void;
}

/**
 * UI-only state for the Directives domain.
 * Canonical Directive and Master Node entities remain in TanStack Query.
 */
export const useDirectivesStore = create<DirectivesUiState>((set) => ({
  selectedDirectiveId: "",
  includeArchived: false,
  searchQuery: "",
  setSelectedDirectiveId: (selectedDirectiveId) => set({ selectedDirectiveId }),
  setIncludeArchived: (includeArchived) => set({ includeArchived }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  reset: () =>
    set({
      selectedDirectiveId: "",
      includeArchived: false,
      searchQuery: "",
    }),
}));
