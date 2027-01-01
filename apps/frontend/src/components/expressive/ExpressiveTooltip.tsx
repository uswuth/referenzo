import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface ExpressiveTooltipProps {
  content: string;
  side?: "top" | "right" | "bottom";
  className?: string;
  children: ReactNode;
}

const TOOLTIP_GAP = 10;
const VIEWPORT_MARGIN = 8;

/**
 * Lightweight, zero-Radix accessible tooltip portaled to `document.body` so
 * scrollable sidebars (`overflow-y-auto`) and clipped containers never cut it
 * off. Safe around disabled buttons when placed on a wrapper container.
 */
export function ExpressiveTooltip({
  content,
  side = "right",
  className,
  children,
}: ExpressiveTooltipProps) {
  const [visible, setVisible] = useState(false);
  const [positionStyle, setPositionStyle] = useState<CSSProperties>({
    visibility: "hidden",
  });
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;

    const aRect = anchor.getBoundingClientRect();
    const tRect = tip.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let top = 0;
    let left = 0;

    if (side === "right") {
      left = aRect.right + TOOLTIP_GAP;
      top = aRect.top + (aRect.height - tRect.height) / 2;
    } else if (side === "top") {
      left = aRect.left + (aRect.width - tRect.width) / 2;
      top = aRect.top - tRect.height - TOOLTIP_GAP;
    } else {
      left = aRect.left + (aRect.width - tRect.width) / 2;
      top = aRect.bottom + TOOLTIP_GAP;
    }

    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - tRect.width - VIEWPORT_MARGIN));
    top = Math.max(VIEWPORT_MARGIN, Math.min(top, vh - tRect.height - VIEWPORT_MARGIN));

    setPositionStyle({
      position: "fixed",
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      visibility: "visible",
    });
  }, [side]);

  useLayoutEffect(() => {
    if (!visible) return;
    updatePosition();
  }, [visible, updatePosition]);

  useEffect(() => {
    if (!visible) return;
    const onReposition = () => updatePosition();
    window.addEventListener("scroll", onReposition, true);
    window.addEventListener("resize", onReposition);
    return () => {
      window.removeEventListener("scroll", onReposition, true);
      window.removeEventListener("resize", onReposition);
    };
  }, [visible, updatePosition]);

  return (
    <span
      ref={anchorRef}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      className={cn("relative inline-flex w-full", className)}
    >
      {children}
      {visible && content && typeof document !== "undefined"
        ? createPortal(
            <span
              ref={tipRef}
              role="tooltip"
              style={positionStyle}
              className="m3-shape-chip m3-type-label-small pointer-events-none z-[var(--md-sys-z-tooltip)] whitespace-nowrap bg-[var(--md-sys-color-inverse-surface)] px-2.5 py-1 text-[var(--md-sys-color-inverse-on-surface)] shadow-[var(--md-sys-elevation-level-2)]"
            >
              {content}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
