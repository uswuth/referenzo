import { create } from "zustand";

interface ProposalsUiState {
  selectedProposalId: string;
  statusFilter: string;
  searchQuery: string;
  setSelectedProposalId: (id: string) => void;
  setStatusFilter: (status: string) => void;
  setSearchQuery: (query: string) => void;
  reset: () => void;
}

export const useProposalsStore = create<ProposalsUiState>((set) => ({
  selectedProposalId: "",
  statusFilter: "pending",
  searchQuery: "",
  setSelectedProposalId: (selectedProposalId) => set({ selectedProposalId }),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  reset: () =>
    set({
      selectedProposalId: "",
      statusFilter: "pending",
      searchQuery: "",
    }),
}));
