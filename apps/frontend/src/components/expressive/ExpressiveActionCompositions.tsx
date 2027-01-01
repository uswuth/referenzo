import { MoreHorizontal, Network, Pencil, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { ExpressiveButton } from "./ExpressiveButton";
import { ExpressiveIconButton } from "./ExpressiveIconButton";
import { ExpressiveJumpLink } from "./ExpressiveJumpLink";
import { ExpressiveShape } from "./shapes";

/**
 * Dashboard Hero: oversized primary CTA anchored by a subtle sunburst silhouette
 * paired with an understated JumpLink.
 */
export function DashboardHeroActions({
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  primaryIcon,
}: {
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel: string;
  onSecondary: () => void;
  primaryIcon?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative inline-flex items-center justify-center">
        <ExpressiveShape
          shape="sunburst"
          tone="primary"
          className="pointer-events-none absolute -inset-4 h-[calc(100%+2rem)] w-[calc(100%+2rem)] opacity-15"
        />
        <ExpressiveButton
          size="xl"
          shape="pill"
          variant="filled"
          leadingIcon={primaryIcon ?? <Plus className="h-5 w-5" />}
          onClick={onPrimary}
        >
          {primaryLabel}
        </ExpressiveButton>
      </div>

      <ExpressiveJumpLink
        affordance="sunburst"
        tone="on-container"
        onClick={onSecondary}
      >
        {secondaryLabel}
      </ExpressiveJumpLink>
    </div>
  );
}

/**
 * Context Space Card: dominant pill Open Canvas action, smaller tonal squircle Edit,
 * and optional compact utility icon action.
 */
export function SpaceCardActions({
  onOpenCanvas,
  onEdit,
  onMore,
}: {
  onOpenCanvas: () => void;
  onEdit: () => void;
  onMore?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 pt-2">
      <div className="flex items-center gap-2">
        <ExpressiveButton
          size="md"
          shape="pill"
          variant="filled"
          leadingIcon={<Network className="h-4 w-4" />}
          onClick={onOpenCanvas}
        >
          Open Canvas
        </ExpressiveButton>
        <ExpressiveButton
          size="sm"
          shape="squircle"
          variant="tonal"
          leadingIcon={<Pencil className="h-3.5 w-3.5" />}
          onClick={onEdit}
        >
          Edit
        </ExpressiveButton>
      </div>

      {onMore ? (
        <ExpressiveIconButton variant="outlined" size="sm" label="More options" onClick={onMore}>
          <MoreHorizontal className="h-4 w-4" />
        </ExpressiveIconButton>
      ) : null}
    </div>
  );
}

/**
 * Context Directive Card: expressive JumpLink for opening Canvas paired with a
 * distinct squircle Edit action.
 */
export function DirectiveCardActions({
  onOpenCanvas,
  onEdit,
}: {
  onOpenCanvas: () => void;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      <ExpressiveJumpLink affordance="circle-to-squircle" tone="primary" onClick={onOpenCanvas}>
        Open Canvas
      </ExpressiveJumpLink>
      <ExpressiveButton
        size="sm"
        shape="squircle"
        variant="tonal"
        leadingIcon={<Pencil className="h-3.5 w-3.5" />}
        onClick={onEdit}
      >
        Edit
      </ExpressiveButton>
    </div>
  );
}

/**
 * Dialog Actions: strong confirmation pill balanced by a restrained text cancel.
 */
export function DialogActions({
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  pending = false,
  onConfirm,
  onCancel,
}: {
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-3">
      <ExpressiveButton variant="text" size="md" onClick={onCancel} disabled={pending}>
        {cancelLabel}
      </ExpressiveButton>
      <ExpressiveButton
        variant={destructive ? "danger" : "filled"}
        size="md"
        shape="pill"
        loading={pending}
        onClick={onConfirm}
      >
        {confirmLabel}
      </ExpressiveButton>
    </div>
  );
}
