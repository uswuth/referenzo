import {
  Archive,
  Crosshair,
  LayoutGrid,
  Link2,
  Maximize2,
  Network,
  Pencil,
  Plus,
} from "lucide-react";
import { useEffect, useRef } from "react";
import {
  ExpressiveMenuItem,
  ExpressiveMenuLabel,
  ExpressiveMenuSeparator,
} from "@/components/expressive";
import type { ContextNodeDTO } from "@/types/api/contextNodes";
import type { GraphLayoutMode } from "./graphLayout";

export interface CanvasContextMenuState {
  x: number;
  y: number;
  node?: ContextNodeDTO;
}

export interface CanvasContextMenuProps {
  menu: CanvasContextMenuState;
  readOnly: boolean;
  totalNodeCount: number;
  onClose: () => void;
  onAddNode: () => void;
  onEditNode: (node: ContextNodeDTO) => void;
  onAddChildNode: (node: ContextNodeDTO) => void;
  onLinkFromNode: (node: ContextNodeDTO) => void;
  onFocusNode: (node: ContextNodeDTO) => void;
  onArchiveNode: (node: ContextNodeDTO) => void;
  onRunLayout: (mode: GraphLayoutMode) => void;
  onFitView: () => void;
}

export function CanvasContextMenu({
  menu,
  readOnly,
  totalNodeCount,
  onClose,
  onAddNode,
  onEditNode,
  onAddChildNode,
  onLinkFromNode,
  onFocusNode,
  onArchiveNode,
  onRunLayout,
  onFitView,
}: CanvasContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const maxLeft = typeof window !== "undefined" ? Math.max(8, window.innerWidth - 224) : menu.x;
  const maxTop = typeof window !== "undefined" ? Math.max(8, window.innerHeight - 280) : menu.y;

  return (
    <div
      ref={ref}
      role="menu"
      style={{
        left: Math.min(menu.x, maxLeft),
        top: Math.min(menu.y, maxTop),
      }}
      className="m3-surface-glass m3-surface-glass--high m3-shape-menu fixed z-[var(--md-sys-z-popover)] w-52 bg-[var(--md-sys-color-surface-container-high)] p-1.5 shadow-[var(--md-sys-elevation-level-4)]"
    >
      {menu.node ? (
        <>
          <ExpressiveMenuLabel>{menu.node.name}</ExpressiveMenuLabel>
          {!readOnly ? (
            <>
              <ExpressiveMenuItem
                icon={<Pencil className="h-3.5 w-3.5" />}
                onSelect={() => {
                  onClose();
                  onEditNode(menu.node!);
                }}
              >
                Edit node
              </ExpressiveMenuItem>
              <ExpressiveMenuItem
                icon={<Plus className="h-3.5 w-3.5" />}
                onSelect={() => {
                  onClose();
                  onAddChildNode(menu.node!);
                }}
              >
                Add child node
              </ExpressiveMenuItem>
              {totalNodeCount >= 2 ? (
                <ExpressiveMenuItem
                  icon={<Link2 className="h-3.5 w-3.5" />}
                  onSelect={() => {
                    onClose();
                    onLinkFromNode(menu.node!);
                  }}
                >
                  Link from node
                </ExpressiveMenuItem>
              ) : null}
            </>
          ) : null}
          <ExpressiveMenuItem
            icon={<Crosshair className="h-3.5 w-3.5" />}
            onSelect={() => {
              onClose();
              onFocusNode(menu.node!);
            }}
          >
            Center node
          </ExpressiveMenuItem>
          {!readOnly && !menu.node.is_master_node ? (
            <>
              <ExpressiveMenuSeparator />
              <ExpressiveMenuItem
                danger
                icon={<Archive className="h-3.5 w-3.5" />}
                onSelect={() => {
                  onClose();
                  onArchiveNode(menu.node!);
                }}
              >
                Archive node
              </ExpressiveMenuItem>
            </>
          ) : null}
        </>
      ) : (
        <>
          <ExpressiveMenuLabel>Canvas</ExpressiveMenuLabel>
          {!readOnly ? (
            <ExpressiveMenuItem
              icon={<Plus className="h-3.5 w-3.5" />}
              onSelect={() => {
                onClose();
                onAddNode();
              }}
            >
              Add node
            </ExpressiveMenuItem>
          ) : null}
          <ExpressiveMenuItem
            icon={<Maximize2 className="h-3.5 w-3.5" />}
            onSelect={() => {
              onClose();
              onFitView();
            }}
          >
            Fit graph to view
          </ExpressiveMenuItem>
          {!readOnly && totalNodeCount > 1 ? (
            <>
              <ExpressiveMenuSeparator />
              <ExpressiveMenuLabel>Auto-Layout</ExpressiveMenuLabel>
              <ExpressiveMenuItem
                icon={<Network className="h-3.5 w-3.5" />}
                onSelect={() => {
                  onClose();
                  onRunLayout("tree-tb");
                }}
              >
                Tree (Top → Bottom)
              </ExpressiveMenuItem>
              <ExpressiveMenuItem
                icon={<Network className="h-3.5 w-3.5 rotate-90" />}
                onSelect={() => {
                  onClose();
                  onRunLayout("tree-lr");
                }}
              >
                Tree (Left → Right)
              </ExpressiveMenuItem>
              <ExpressiveMenuItem
                icon={<LayoutGrid className="h-3.5 w-3.5" />}
                onSelect={() => {
                  onClose();
                  onRunLayout("grid");
                }}
              >
                Tidy grid
              </ExpressiveMenuItem>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
