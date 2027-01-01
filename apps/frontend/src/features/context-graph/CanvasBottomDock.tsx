import {
  FileText,
  Layers,
  Link2,
  Plus,
  Shield,
  Sparkles,
} from "lucide-react";
import { memo } from "react";
import { ExpressiveButton, ExpressiveIconButton } from "@/components/expressive";
import type { ContextNodeType } from "@/types/api/contextNodes";

export interface CanvasBottomDockProps {
  readOnly: boolean;
  mutating: boolean;
  nodeCount: number;
  onAddNode: (defaultType?: ContextNodeType) => void;
  onLinkNodes: () => void;
}

const QUICK_INSERT_TYPES: Array<{
  type: ContextNodeType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: "requirement", label: "Requirement", icon: Shield },
  { type: "rule", label: "Rule", icon: Layers },
  { type: "design", label: "Design", icon: Sparkles },
  { type: "documentation", label: "Docs", icon: FileText },
];

/**
 * Bottom creation & insertion dock:
 * dedicated strictly to creating nodes, quick-inserting typed nodes, and linking.
 */
function CanvasBottomDockInner({
  readOnly,
  mutating,
  nodeCount,
  onAddNode,
  onLinkNodes,
}: CanvasBottomDockProps) {
  if (readOnly) return null;

  return (
    <div
      role="toolbar"
      aria-label="Create and insert on canvas"
      className="pointer-events-auto m3-surface-glass m3-surface-glass--high m3-shape-toolbar flex items-center gap-1 bg-[var(--md-sys-color-surface-container-high)] p-1.5 shadow-[var(--md-sys-elevation-level-3)]"
    >
      <ExpressiveButton
        type="button"
        variant="filled"
        size="sm"
        shape="pill"
        disabled={mutating}
        leadingIcon={<Plus className="h-3.5 w-3.5" />}
        onClick={() => onAddNode("requirement")}
      >
        Add Node
      </ExpressiveButton>

      <ExpressiveButton
        type="button"
        variant="tonal"
        size="sm"
        shape="squircle"
        disabled={mutating || nodeCount < 2}
        leadingIcon={<Link2 className="h-3.5 w-3.5" />}
        onClick={onLinkNodes}
      >
        Link
      </ExpressiveButton>

      <span
        aria-hidden="true"
        className="mx-1 hidden h-5 w-px bg-[var(--md-sys-color-outline-variant)]/70 sm:block"
      />

      <div className="hidden items-center gap-0.5 sm:flex">
        {QUICK_INSERT_TYPES.map(({ type, label, icon: Icon }) => (
          <ExpressiveIconButton
            key={type}
            variant="standard"
            size="sm"
            disabled={mutating}
            label={`Insert ${label} node`}
            onClick={() => onAddNode(type)}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>
        ))}
      </div>
    </div>
  );
}

export const CanvasBottomDock = memo(CanvasBottomDockInner);
