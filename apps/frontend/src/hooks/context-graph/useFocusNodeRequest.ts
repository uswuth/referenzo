import { useEffect, useRef } from "react";

export interface FocusNodeRequestOptions<TNode extends { id: string }> {
  /** One-shot node focus request supplied by app-level composition. */
  focusNodeId?: string;
  /** True once graph data has finished initializing. */
  ready: boolean;
  nodes?: readonly TNode[];
  onFocus: (node: TNode) => void;
  onConsumed?: () => void;
}

/**
 * Applies a composition-owned focus request once, after the graph has
 * initialized, and acknowledges it so stale selection cannot be reapplied.
 */
export function useFocusNodeRequest<TNode extends { id: string }>({
  focusNodeId,
  ready,
  nodes,
  onFocus,
  onConsumed,
}: FocusNodeRequestOptions<TNode>) {
  const consumedFocusNodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!focusNodeId) {
      consumedFocusNodeRef.current = null;
      return;
    }
    if (consumedFocusNodeRef.current === focusNodeId || !ready) return;

    const targetNode = nodes?.find((node) => node.id === focusNodeId);
    consumedFocusNodeRef.current = focusNodeId;
    if (targetNode) {
      onFocus(targetNode);
    }
    onConsumed?.();
  }, [focusNodeId, nodes, onConsumed, onFocus, ready]);
}
