import { X } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import { ExpressiveIconButton } from "./ExpressiveIconButton";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ExpressiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Optional persistent trigger element to restore focus to on close (essential when opened from a menu item that unmounts). */
  returnFocusRef?: RefObject<HTMLElement | null>;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}

const SIZE_CLASSES = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
} as const;

export function ExpressiveDialog({
  open,
  onOpenChange,
  title,
  description,
  returnFocusRef,
  size = "md",
  children,
}: ExpressiveDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  const returnFocusRefRef = useRef(returnFocusRef);

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
    returnFocusRefRef.current = returnFocusRef;
  });

  useEffect(() => {
    if (!open) return;

    const currentActive = document.activeElement;
    const previousActive =
      currentActive instanceof HTMLElement ? currentActive : null;
    previousActiveRef.current = previousActive;
    const preferredReturnTarget = returnFocusRefRef.current?.current ?? null;

    // Move focus inside dialog (prefer first input/textarea/select, else first focusable, else panel).
    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const firstInput = panel.querySelector<HTMLElement>(
        "input:not([disabled]), textarea:not([disabled]), select:not([disabled])",
      );
      const firstFocusable = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (firstInput ?? firstFocusable ?? panel).focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChangeRef.current(false);
        return;
      }

      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;

      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);

      // Restore focus to explicit persistent trigger ref, or previously focused element if still mounted.
      const target =
        preferredReturnTarget && preferredReturnTarget.isConnected
          ? preferredReturnTarget
          : previousActive && previousActive.isConnected
            ? previousActive
            : null;
      if (target) {
        window.requestAnimationFrame(() => {
          if (target.isConnected) {
            target.focus();
          }
        });
      }
    };
  }, [open]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--md-sys-z-modal)] flex items-center justify-center p-4"
      role="presentation"
    >
      {/* Scrim */}
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 bg-[var(--md-sys-color-scrim)]/50 transition-opacity duration-[var(--md-sys-motion-duration-short)]"
      />

      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`m3-shape-dialog relative z-10 w-full ${SIZE_CLASSES[size]} max-h-[90dvh] overflow-y-auto bg-[var(--md-sys-color-surface-container-high)] p-6 text-[var(--md-sys-color-on-surface)] shadow-[var(--md-sys-elevation-level-4)] ring-1 ring-[var(--md-sys-color-outline-variant)]/60 focus:outline-none`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 id={titleId} className="m3-type-headline-small text-[var(--md-sys-color-on-surface)]">
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]"
              >
                {description}
              </p>
            ) : null}
          </div>
          <ExpressiveIconButton
            variant="standard"
            size="sm"
            label="Close dialog"
            onClick={() => onOpenChange(false)}
          >
            <X className="h-4 w-4" />
          </ExpressiveIconButton>
        </div>

        {children}
      </div>
    </div>,
    document.body,
  );
}
