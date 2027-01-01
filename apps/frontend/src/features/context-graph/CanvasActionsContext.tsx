import { createContext, useContext } from "react";
import type { ContextNodeDTO } from "@/types/api/contextNodes";

export interface CanvasNodeActions {
  readOnly: boolean;
  mutating: boolean;
  totalNodeCount: number;
  onEditNode: (node: ContextNodeDTO) => void;
  onAddChildNode: (node: ContextNodeDTO) => void;
  onLinkFromNode: (node: ContextNodeDTO) => void;
  onFocusNode: (node: ContextNodeDTO) => void;
  onArchiveNode: (node: ContextNodeDTO) => void;
}

const NOOP_ACTIONS: CanvasNodeActions = {
  readOnly: true,
  mutating: false,
  totalNodeCount: 0,
  onEditNode: () => {},
  onAddChildNode: () => {},
  onLinkFromNode: () => {},
  onFocusNode: () => {},
  onArchiveNode: () => {},
};

export const CanvasActionsContext = createContext<CanvasNodeActions>(NOOP_ACTIONS);

export function useCanvasNodeActions(): CanvasNodeActions {
  return useContext(CanvasActionsContext);
}
