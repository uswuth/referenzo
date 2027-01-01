import { create } from "zustand";

interface WorkspaceSelectionState {
  selectedWorkspaceId: string;
  selectedSpaceId: string;
  setSelectedWorkspaceId: (workspaceId: string) => void;
  setSelectedSpaceId: (spaceId: string) => void;
}

/**
 * Shared workspace and Context Space selection state.
 * Server entities live strictly in TanStack Query; page-specific filters and
 * dialogs remain local to their screens.
 */
export const useWorkspaceSelectionStore = create<WorkspaceSelectionState>((set) => ({
  selectedWorkspaceId: "",
  selectedSpaceId: "",
  setSelectedWorkspaceId: (selectedWorkspaceId) =>
    set({ selectedWorkspaceId, selectedSpaceId: "" }),
  setSelectedSpaceId: (selectedSpaceId) => set({ selectedSpaceId }),
}));
