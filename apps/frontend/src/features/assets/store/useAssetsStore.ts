import { create } from "zustand";

interface AssetsUiState {
  selectedAssetId: string;
  includeArchived: boolean;
  searchQuery: string;
  setSelectedAssetId: (id: string) => void;
  setIncludeArchived: (include: boolean) => void;
  setSearchQuery: (query: string) => void;
  reset: () => void;
}

export const useAssetsStore = create<AssetsUiState>((set) => ({
  selectedAssetId: "",
  includeArchived: false,
  searchQuery: "",
  setSelectedAssetId: (selectedAssetId) => set({ selectedAssetId }),
  setIncludeArchived: (includeArchived) => set({ includeArchived }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  reset: () =>
    set({
      selectedAssetId: "",
      includeArchived: false,
      searchQuery: "",
    }),
}));
