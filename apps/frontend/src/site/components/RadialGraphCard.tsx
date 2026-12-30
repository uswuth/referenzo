import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ConnectedButtonGroup } from "../shared/m3/M3Primitives";
import { M3_SHAPE_PATHS, type M3ShapeKind } from "../shared/m3/M3Shapes";
import "../../styles/site/radial-graph-card.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export type GraphEdgeMode = "connected" | "all";
type GraphState = "connected" | "scattered";
type NodeTone = "primary" | "secondary" | "tertiary";

interface GraphNodeDef {
  id: string;
  label: string;
  shape: M3ShapeKind;
  morphTo: M3ShapeKind;
  tone: NodeTone;
  isRoot?: boolean;
  cx: number;
  cy: number;
  fx: number;
  fy: number;
}

/* Space Capsule layout — internal project context inside one boundary, external AI outside */
const GRAPH_NODES: GraphNodeDef[] = [
  { id: "core", label: "Context Space", shape: "clover", morphTo: "flower", tone: "primary", isRoot: true, cx: 41, cy: 42, fx: 40, fy: 36 },
  { id: "req", label: "Nodes", shape: "arch", morphTo: "pill", tone: "secondary", cx: 18, cy: 28, fx: 15, fy: 18 },
  { id: "refs", label: "References", shape: "cookie", morphTo: "sunburst", tone: "secondary", cx: 22, cy: 71, fx: 18, fy: 80 },
  { id: "dir", label: "Directives", shape: "pill", morphTo: "arch", tone: "primary", cx: 48, cy: 72, fx: 50, fy: 80 },
  { id: "ai", label: "AI Clients", shape: "sunburst", morphTo: "cookie", tone: "tertiary", cx: 81, cy: 28, fx: 83, fy: 20 },
  { id: "prop", label: "Proposals", shape: "flower", morphTo: "clover", tone: "tertiary", cx: 82, cy: 69, fx: 84, fy: 76 },
];

const GRAPH_EDGES: Array<[string, string]> = [
  ["core", "req"],
  ["core", "refs"],
  ["core", "dir"],
  ["req", "dir"],
  ["dir", "ai"],
  ["core", "ai"],
  ["ai", "prop"],
  ["prop", "core"],
];

/* Real Referenzo AI workflow loop — concise UX vocabulary */
const WORKFLOW_STEPS: Array<{
  from: string;
  to: string;
  status: string;
  tone: NodeTone;
  shape: M3ShapeKind;
}> = [
  { from: "ai", to: "core", status: "Pulling context", tone: "tertiary", shape: "sunburst" },
  { from: "core", to: "req", status: "Loading specs", tone: "secondary", shape: "arch" },
  { from: "core", to: "dir", status: "Applying rules", tone: "primary", shape: "clover" },
  { from: "dir", to: "ai", status: "Ready to build", tone: "primary", shape: "flower" },
  { from: "ai", to: "prop", status: "Drafting update", tone: "tertiary", shape: "cookie" },
  { from: "prop", to: "core", status: "Saved on review", tone: "primary", shape: "clover" },
];

const TONE_MAP: Record<NodeTone, { bg: string; fg: string; container: string; onContainer: string }> = {
  primary: {
    bg: "var(--md-sys-color-primary)",
    fg: "var(--md-sys-color-on-primary)",
    container: "var(--md-sys-color-primary-container)",
    onContainer: "var(--md-sys-color-on-primary-container)",
  },
  secondary: {
    bg: "var(--md-sys-color-secondary)",
    fg: "var(--md-sys-color-on-secondary)",
    container: "var(--md-sys-color-secondary-container)",
    onContainer: "var(--md-sys-color-on-secondary-container)",
  },
  tertiary: {
    bg: "var(--md-sys-color-tertiary)",
    fg: "var(--md-sys-color-on-tertiary)",
    container: "var(--md-sys-color-tertiary-container)",
    onContainer: "var(--md-sys-color-on-tertiary-container)",
  },
};

function buildSCurve(ax: number, ay: number, bx: number, by: number): string {
  const dx = bx - ax;
  const c1x = ax + dx * 0.48;
  const c2x = bx - dx * 0.48;
  return `M ${ax.toFixed(1)} ${ay.toFixed(1)} C ${c1x.toFixed(1)} ${ay.toFixed(1)}, ${c2x.toFixed(1)} ${by.toFixed(1)}, ${bx.toFixed(1)} ${by.toFixed(1)}`;
}

interface RadialGraphCardProps {
  connected: boolean;
  onConnectedChange?: (next: boolean) => void;
  edgeMode?: GraphEdgeMode;
  onEdgeModeChange?: (next: GraphEdgeMode) => void;
  selectedNodeId?: string;
  onSelectNodeId?: (id: string) => void;
}

export function RadialGraphCard({
  connected,
  onConnectedChange,
  selectedNodeId: controlledSelectedId,
  onSelectNodeId,
}: RadialGraphCardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 380 });
  const [internalSelectedId, setInternalSelectedId] = useState<string>("core");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [wfStep, setWfStep] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [revealDone, setRevealDone] = useState(false);
  const [inView, setInView] = useState(false);
  const hasPlayedRevealRef = useRef(false);

  // Measure real stage dimensions so S-curve edges align 1:1 with node centers
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduceMotion(mq.matches);
      if (mq.matches) {
        hasPlayedRevealRef.current = true;
        setRevealDone(true);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Track when the graph card enters view so the relationship cascade plays right on reveal
  useEffect(() => {
    const el = stageRef.current;
    if (!el || hasPlayedRevealRef.current) return;
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top 78%",
      once: true,
      onEnter: () => setInView(true),
    });
    return () => st.kill();
  }, []);

  // GSAP relationship-ordered pop & connect cascade (fires once on scroll reveal in connected mode)
  useGSAP(
    () => {
      if (!inView || !connected || reduceMotion || hasPlayedRevealRef.current) {
        return;
      }
      const root = rootRef.current;
      if (!root) return;

      hasPlayedRevealRef.current = true;

      const nodeEl = (id: string) =>
        root.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
      const edgeEl = (key: string) =>
        root.querySelector<SVGPathElement>(`[data-edge-key="${key}"]`);

      const capsule = root.querySelector<HTMLElement>(".rfz-rg__capsule");
      const spotlight = root.querySelector<SVGElement>(".rfz-rg__spotlight");

      const orderedNodeIds = ["core", "req", "refs", "dir", "ai", "prop"];
      const orderedNodes = orderedNodeIds
        .map(nodeEl)
        .filter((el): el is HTMLElement => Boolean(el));
      const allEdges = Array.from(
        root.querySelectorAll<SVGPathElement>(".rfz-rg__edge"),
      );

      // Hide nodes & edges cleanly before sequencing
      gsap.set(orderedNodes, {
        opacity: 0,
        scale: 0.45,
        xPercent: -50,
        yPercent: -50,
      });
      gsap.set(allEdges, {
        strokeDasharray: 1,
        strokeDashoffset: 1,
        opacity: 0,
      });
      if (capsule) gsap.set(capsule, { opacity: 0, scale: 0.94 });
      if (spotlight) gsap.set(spotlight, { opacity: 0, scale: 0.6 });

      const tl = gsap.timeline({
        defaults: { overwrite: "auto" },
        onComplete: () => {
          gsap.set(orderedNodes, { clearProps: "transform,opacity" });
          gsap.set(allEdges, {
            clearProps: "strokeDasharray,strokeDashoffset,opacity",
          });
          if (capsule) gsap.set(capsule, { clearProps: "transform,opacity" });
          if (spotlight) gsap.set(spotlight, { clearProps: "transform,opacity" });
          setRevealDone(true);
        },
      });

      const drawEdge = (key: string, at: string | number, dur = 0.34) => {
        const el = edgeEl(key);
        if (!el) return;
        tl.to(
          el,
          {
            strokeDashoffset: 0,
            opacity: 0.62,
            duration: dur,
            ease: "power2.out",
          },
          at,
        );
      };

      const popNode = (id: string, at: string | number, scaleFrom = 0.42) => {
        const el = nodeEl(id);
        if (!el) return;
        tl.fromTo(
          el,
          { opacity: 0, scale: scaleFrom, xPercent: -50, yPercent: -50 },
          {
            opacity: 1,
            scale: 1,
            xPercent: -50,
            yPercent: -50,
            duration: 0.44,
            ease: "back.out(1.75)",
          },
          at,
        );
      };

      // Stage 0: Context Space boundary + Root node
      if (capsule) {
        tl.to(capsule, { opacity: 1, scale: 1, duration: 0.4, ease: "power2.out" }, 0);
      }
      popNode("core", 0.08, 0.35);
      if (spotlight) {
        tl.to(spotlight, { opacity: 0.44, scale: 1.18, duration: 0.45, ease: "power2.out" }, 0.12);
      }

      // Stage 1: Inner context nodes connect outward one by one
      drawEdge("core-req", 0.34, 0.32);
      popNode("req", 0.54);

      drawEdge("core-refs", 0.56, 0.32);
      popNode("refs", 0.76);

      drawEdge("core-dir", 0.78, 0.32);
      popNode("dir", 0.98);

      // Subtle internal cross-link once both Nodes & Directives exist
      drawEdge("req-dir", 1.14, 0.28);

      // Stage 2: External AI Clients connect across the Context Space boundary
      drawEdge("core-ai", 1.24, 0.36);
      drawEdge("dir-ai", 1.32, 0.34);
      popNode("ai", 1.48);

      // Stage 3: Proposals loop closes back into Context Space
      drawEdge("ai-prop", 1.72, 0.3);
      popNode("prop", 1.9);
      drawEdge("prop-core", 2.08, 0.4);
    },
    { scope: rootRef, dependencies: [inView, connected, reduceMotion] },
  );

  // Calm continuous AI workflow loop once the relationship reveal completes
  useEffect(() => {
    if (!connected || reduceMotion || !revealDone) return;
    const id = window.setInterval(() => {
      setWfStep((prev) => (prev + 1) % WORKFLOW_STEPS.length);
    }, 1750);
    return () => window.clearInterval(id);
  }, [connected, reduceMotion, revealDone]);

  const selectedId = controlledSelectedId ?? internalSelectedId;
  const setSelectedId = (id: string) => {
    setInternalSelectedId(id);
    onSelectNodeId?.(id);
  };

  const currentFlow = WORKFLOW_STEPS[wfStep];
  const focusId = hoveredId ?? selectedId;
  const focusNode = GRAPH_NODES.find((n) => n.id === focusId) ?? GRAPH_NODES[0];
  const focusTone = TONE_MAP[focusNode.tone];
  const flowTone = TONE_MAP[currentFlow.tone];

  const neighbors = useMemo(() => {
    const set = new Set<string>([focusId]);
    for (const [a, b] of GRAPH_EDGES) {
      if (a === focusId || b === focusId) {
        set.add(a);
        set.add(b);
      }
    }
    return set;
  }, [focusId]);

  const getCoords = (node: GraphNodeDef) => ({
    x: connected ? node.cx : node.fx,
    y: connected ? node.cy : node.fy,
  });

  const spot = getCoords(focusNode);
  const flowFrom = getCoords(GRAPH_NODES.find((n) => n.id === currentFlow.from)!);
  const flowTo = getCoords(GRAPH_NODES.find((n) => n.id === currentFlow.to)!);
  const activeFlowPath = buildSCurve(
    (flowFrom.x / 100) * size.w,
    (flowFrom.y / 100) * size.h,
    (flowTo.x / 100) * size.w,
    (flowTo.y / 100) * size.h,
  );

  return (
    <div ref={rootRef} className="rfz-rg" data-connected={connected} data-revealing={inView && connected && !revealDone && !reduceMotion}>
      <div className="rfz-rg__bar">
        <ConnectedButtonGroup<GraphState>
          ariaLabel="Context connection state"
          value={connected ? "connected" : "scattered"}
          onChange={(next) => onConnectedChange?.(next === "connected")}
          options={[
            { value: "connected", label: "Connected" },
            { value: "scattered", label: "Scattered" },
          ]}
        />

        {/* Expressive M3 tonal status chip with morphing/spinning shape badge */}
        <div
          className="rfz-rg__chip"
          data-active={connected}
          aria-live="polite"
          style={
            connected
              ? ({
                  backgroundColor: flowTone.container,
                  color: flowTone.onContainer,
                } as CSSProperties)
              : undefined
          }
        >
          <span className="rfz-rg__chip-shape" data-spin={connected && !reduceMotion} aria-hidden="true">
            <svg viewBox="0 0 100 100">
              <path
                d={M3_SHAPE_PATHS[connected ? currentFlow.shape : "cookie"]}
                fill={connected ? flowTone.bg : "currentColor"}
                opacity={connected ? 1 : 0.45}
              />
            </svg>
          </span>
          <span className="rfz-rg__chip-label">
            {connected ? currentFlow.status : "No shared link"}
          </span>
        </div>
      </div>

      <div
        ref={stageRef}
        className="rfz-rg__stage"
        onPointerLeave={() => setHoveredId(null)}
      >
        {/* Single unified organic Context Space boundary capsule */}
        <div className="rfz-rg__capsule" data-visible={connected} aria-hidden="true">
          <span className="rfz-rg__capsule-tag">Context Space</span>
        </div>

        {/* Gliding organic M3 Expressive focus spotlight */}
        <svg
          viewBox="0 0 100 100"
          className="rfz-rg__spotlight"
          style={{
            left: `${spot.x}%`,
            top: `${spot.y}%`,
            fill: focusTone.container,
            transform: `translate(-50%, -50%) rotate(${spot.x * 0.55}deg) scale(${focusNode.isRoot ? 1.18 : 1})`,
          }}
          aria-hidden="true"
        >
          <path d={M3_SHAPE_PATHS[focusNode.morphTo]} />
        </svg>

        {/* Exact 1:1 pixel-aligned horizontal S-curve wires + live workflow pulse */}
        {connected ? (
          <svg
            viewBox={`0 0 ${size.w} ${size.h}`}
            className="rfz-rg__edges"
            aria-hidden="true"
          >
            {GRAPH_EDGES.map(([a, b]) => {
              const na = GRAPH_NODES.find((n) => n.id === a)!;
              const nb = GRAPH_NODES.find((n) => n.id === b)!;
              const pa = getCoords(na);
              const pb = getCoords(nb);
              const d = buildSCurve(
                (pa.x / 100) * size.w,
                (pa.y / 100) * size.h,
                (pb.x / 100) * size.w,
                (pb.y / 100) * size.h,
              );
              const isRelated = a === focusId || b === focusId;
              const isDim = hoveredId !== null && !isRelated;

              return (
                <g key={`${a}-${b}`}>
                  <path
                    d={d}
                    pathLength={1}
                    data-edge-key={`${a}-${b}`}
                    className="rfz-rg__edge"
                    data-dim={isDim}
                  />
                  {revealDone && isRelated ? (
                    <path
                      key={`${a}-${b}-${focusId}`}
                      d={d}
                      pathLength={1}
                      stroke={focusTone.bg}
                      className="rfz-rg__edge-active"
                    />
                  ) : null}
                </g>
              );
            })}

            {/* Active AI workflow directional beam & traveling M3 pulse */}
            {revealDone && !reduceMotion ? (
              <g key={`flow-${wfStep}`}>
                <path
                  d={activeFlowPath}
                  pathLength={1}
                  stroke={flowTone.bg}
                  className="rfz-rg__edge-flow"
                />
                <circle r="5.5" fill={flowTone.bg} className="rfz-rg__pulse-dot">
                  <animateMotion
                    dur="1.45s"
                    repeatCount="1"
                    fill="freeze"
                    calcMode="spline"
                    keyTimes="0;1"
                    keySplines="0.4 0 0.2 1"
                    path={activeFlowPath}
                  />
                </circle>
                <circle r="11" fill={flowTone.bg} opacity="0.24">
                  <animateMotion
                    dur="1.45s"
                    repeatCount="1"
                    fill="freeze"
                    calcMode="spline"
                    keyTimes="0;1"
                    keySplines="0.4 0 0.2 1"
                    path={activeFlowPath}
                  />
                </circle>
              </g>
            ) : null}
          </svg>
        ) : null}

        {/* Shape-morphing M3 nodes — active workflow nodes gently spin their shape badge */}
        {GRAPH_NODES.map((node) => {
          const { x, y } = getCoords(node);
          const isSelected = focusId === node.id;
          const isWorking =
            revealDone &&
            connected &&
            !reduceMotion &&
            (currentFlow.from === node.id || currentFlow.to === node.id);
          const isDim = connected && hoveredId !== null && !neighbors.has(node.id) && !isWorking;
          const tone = TONE_MAP[node.tone];

          return (
            <button
              key={node.id}
              type="button"
              data-node-id={node.id}
              className={`rfz-rg__node ${node.isRoot ? "rfz-rg__node--root" : ""}`}
              data-selected={isSelected}
              data-working={isWorking}
              data-dim={isDim}
              style={
                {
                  left: `${x}%`,
                  top: `${y}%`,
                  "--node-active-bg": tone.bg,
                  "--node-active-fg": tone.fg,
                } as CSSProperties
              }
              onClick={() => setSelectedId(node.id)}
              onPointerEnter={() => setHoveredId(node.id)}
              aria-label={`Focus ${node.label} node`}
            >
              <span className="rfz-rg__shape-badge" data-spin={isWorking} aria-hidden="true">
                <svg viewBox="0 0 100 100">
                  <path
                    d={M3_SHAPE_PATHS[isSelected || isWorking ? node.morphTo : node.shape]}
                    fill={node.isRoot || isSelected ? "currentColor" : tone.bg}
                    opacity={node.isRoot || isSelected ? 0.94 : 0.9}
                  />
                </svg>
              </span>
              <span className="rfz-rg__label">{node.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
