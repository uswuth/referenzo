import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface ExpressiveMenuProps {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    "aria-expanded": boolean;
    "aria-haspopup": "menu";
    "aria-controls": string;
  }) => ReactNode;
  align?: "start" | "end";
  widthClassName?: string;
  className?: string;
  children: (close: () => void) => ReactNode;
}

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 8;

/**
 * Accessible, zero-Radix floating menu built with native DOM focus handling,
 * outside-click dismissal, Escape close, and M3 Expressive glass surfaces.
 *
 * Portaled to `document.body` with fixed viewport positioning so scrollable
 * sidebars (`overflow-y-auto`) and clipped containers never cut off the menu.
 */
export function ExpressiveMenu({
  trigger,
  align = "start",
  widthClassName = "w-64",
  className,
  children,
}: ExpressiveMenuProps) {
  const [open, setOpen] = useState(false);
  const [positionStyle, setPositionStyle] = useState<CSSProperties>({
    visibility: "hidden",
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const updatePosition = useCallback(() => {
    const triggerEl = rootRef.current;
    const menuEl = menuRef.current;
    if (!triggerEl || !menuEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const menuRect = menuEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = align === "end" ? triggerRect.right - menuRect.width : triggerRect.left;
    left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(left, vw - menuRect.width - VIEWPORT_MARGIN),
    );

    const spaceBelow = vh - triggerRect.bottom - MENU_GAP - VIEWPORT_MARGIN;
    const spaceAbove = triggerRect.top - MENU_GAP - VIEWPORT_MARGIN;
    const openUpward = menuRect.height > spaceBelow && spaceAbove > spaceBelow;

    let top = openUpward
      ? triggerRect.top - menuRect.height - MENU_GAP
      : triggerRect.bottom + MENU_GAP;
    top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(top, vh - menuRect.height - VIEWPORT_MARGIN),
    );

    setPositionStyle({
      position: "fixed",
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      visibility: "visible",
    });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    const onReposition = () => updatePosition();

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, updatePosition]);

  const close = () => setOpen(false);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      {trigger({
        open,
        toggle: () => setOpen((prev) => !prev),
        "aria-expanded": open,
        "aria-haspopup": "menu",
        "aria-controls": menuId,
      })}

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              style={positionStyle}
              className={cn(
                "m3-surface-floating m3-shape-menu z-[var(--md-sys-z-popover)] p-2",
                widthClassName,
              )}
            >
              {children(close)}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export interface ExpressiveMenuItemProps {
  icon?: ReactNode;
  trailing?: ReactNode;
  danger?: boolean;
  onSelect: () => void;
  children: ReactNode;
}

export function ExpressiveMenuItem({
  icon,
  trailing,
  danger = false,
  onSelect,
  children,
}: ExpressiveMenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={cn(
        "m3-interactive m3-shape-nav-item flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium",
        danger
          ? "text-[var(--md-sys-color-error)]"
          : "text-[var(--md-sys-color-on-surface)]",
      )}
    >
      <span className="relative z-10 flex min-w-0 items-center gap-2.5">
        {icon ? (
          <span className="inline-flex shrink-0 items-center opacity-80" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <span className="truncate">{children}</span>
      </span>
      {trailing ? <span className="relative z-10 shrink-0">{trailing}</span> : null}
    </button>
  );
}

export function ExpressiveMenuSeparator() {
  return (
    <div
      role="separator"
      className="my-1.5 h-px bg-[var(--md-sys-color-outline-variant)]/70"
    />
  );
}

export function ExpressiveMenuLabel({ children }: { children: ReactNode }) {
  return (
    <p className="m3-type-label-small px-3 pb-1 pt-1.5 uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
      {children}
    </p>
  );
}
