import type { ContextSpace } from "@/types/api/contextSpaces";
import type { CanvasLayersWorkspace } from "../CanvasLayersPanel";
import { ContextGraphCanvas } from "../ContextGraphCanvas";

export interface CanvasPageProps {
  workspaceId: string;
  space: ContextSpace;
  workspaces: CanvasLayersWorkspace[];
  spaces: ContextSpace[];
  /** One-shot focus request owned by the app composition layer. */
  focusNodeId?: string;
  onFocusNodeConsumed?: () => void;
  /** Called when the user switches workspace/space from the canvas chrome. */
  onSelectTarget: (workspaceId: string, spaceId: string) => void;
  onBack: () => void;
  onOpenProfile?: () => void;
}

export function CanvasPage({
  workspaceId,
  space,
  workspaces,
  spaces,
  focusNodeId,
  onFocusNodeConsumed,
  onSelectTarget,
  onBack,
  onOpenProfile,
}: CanvasPageProps) {
  return (
    <ContextGraphCanvas
      workspaceId={workspaceId}
      space={space}
      workspaces={workspaces}
      spaces={spaces}
      focusNodeId={focusNodeId}
      onFocusNodeConsumed={onFocusNodeConsumed}
      onSelectTarget={onSelectTarget}
      onBack={onBack}
      onOpenProfile={onOpenProfile}
      fullscreen
    />
  );
}
