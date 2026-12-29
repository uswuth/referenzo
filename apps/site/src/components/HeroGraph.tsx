import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { HeroGraphStatic } from "./HeroGraphStatic";
import {
  NODE_BY_ID,
  NODE_CONNECTIONS,
  type GraphNodeId,
} from "./graph-data";
import type { GraphInteraction } from "./Graph3D";

const Graph3D = lazy(() => import("./Graph3D"));

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

export function HeroGraph() {
  const [selected, setSelected] = useState<GraphNodeId>("project");
  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());
  const [webgl, setWebgl] = useState<boolean>(() => detectWebGL());
  const [inView, setInView] = useState(true);

  const stageRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<GraphInteraction>({
    dragX: 0,
    dragY: 0,
    moved: false,
  });
  const dragState = useRef({
    active: false,
    lastX: 0,
    lastY: 0,
    startX: 0,
    startY: 0,
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    setWebgl(detectWebGL());
  }, []);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin: "120px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const node = stageRef.current;
    if (!node) return;

    dragState.current = {
      active: true,
      lastX: event.clientX,
      lastY: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
    };
    interactionRef.current.moved = false;
    node.classList.add("is-dragging");

    const onMove = (moveEvent: PointerEvent) => {
      const state = dragState.current;
      if (!state.active) return;
      const dx = moveEvent.clientX - state.lastX;
      const dy = moveEvent.clientY - state.lastY;
      state.lastX = moveEvent.clientX;
      state.lastY = moveEvent.clientY;
      if (
        Math.hypot(
          moveEvent.clientX - state.startX,
          moveEvent.clientY - state.startY,
        ) > 5
      ) {
        interactionRef.current.moved = true;
      }
      interactionRef.current.dragX += dx * 0.006;
      interactionRef.current.dragY = Math.max(
        -0.5,
        Math.min(0.5, interactionRef.current.dragY + dy * 0.004),
      );
    };

    const onUp = () => {
      dragState.current.active = false;
      node.classList.remove("is-dragging");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const node = NODE_BY_ID[selected];
  const connections = NODE_CONNECTIONS[selected] ?? 0;
  const interactive = webgl && !reduced;

  return (
    <div
      ref={stageRef}
      className="hero-stage"
      data-hero-stage
      onPointerDown={handlePointerDown}
    >
      <div className="hero-stage__top">
        <span className="mono-label hero-stage__label">
          <span className="status-dot" aria-hidden="true" />
          Context graph
        </span>
        <span className="mono-label hero-stage__meta">Atlas · R / 001</span>
      </div>

      <div className="hero-stage__canvas">
        {interactive ? (
          <Suspense fallback={<HeroGraphStatic />}>
            <Graph3D
              selected={selected}
              onSelect={(id) => setSelected(id ?? "project")}
              interactionRef={interactionRef}
              paused={!inView}
            />
          </Suspense>
        ) : (
          <HeroGraphStatic />
        )}
      </div>

      <div className="hero-stage__node" aria-live="polite">
        <p className="mono-label hero-stage__node-kind">
          {node.kind} · {connections} links
        </p>
        <p className="hero-stage__node-label">{node.label}</p>
        <p className="hero-stage__node-desc">{node.description}</p>
      </div>

      <div className="hero-stage__hint mono-label" aria-hidden="true">
        {interactive ? (
          <>
            <svg viewBox="0 0 20 20" width="15" height="15" fill="none">
              <path
                d="M4.5 10a5.5 5.5 0 0 1 9.39-3.89M15.5 10a5.5 5.5 0 0 1-9.39 3.89M14.4 3.2v3.3h-3.3M5.6 16.8v-3.3h3.3"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Drag to rotate · Select a node
          </>
        ) : (
          "Project context · Static preview"
        )}
      </div>
    </div>
  );
}
