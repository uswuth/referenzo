import gsap from "gsap";
import { useRef, useState, type ReactNode } from "react";
import { M3Shape } from "../shared/m3/M3Shapes";
import { FragmentedToConnectedVisual } from "./ProductVisuals";
import type { GraphEdgeMode } from "./RadialGraphCard";
import "./product-band-variants.css";

interface ProductBandProps {
  connected: boolean;
  onConnectedChange: (next: boolean) => void;
}

interface MagneticFloatProps {
  className: string;
  baseRotate?: number;
  strength?: number;
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

function MagneticFloat({
  className,
  baseRotate = 0,
  strength = 12,
  active,
  onClick,
  children,
}: MagneticFloatProps) {
  const elRef = useRef<HTMLButtonElement>(null);

  const canTilt = () =>
    typeof window !== "undefined" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = elRef.current;
    if (!el || !canTilt()) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;

    gsap.to(el, {
      x: nx * strength,
      y: ny * strength,
      rotation: baseRotate + nx * 1.6,
      skewX: nx * 2.2,
      skewY: ny * 1.6,
      duration: 0.42,
      ease: "power3.out",
      overwrite: "auto",
    });
  };

  const handleLeave = () => {
    const el = elRef.current;
    if (!el) return;
    gsap.to(el, {
      x: 0,
      y: 0,
      rotation: baseRotate,
      skewX: 0,
      skewY: 0,
      duration: 0.65,
      ease: "elastic.out(1, 0.58)",
      overwrite: "auto",
    });
  };

  return (
    <button
      ref={elRef}
      type="button"
      className={className}
      data-active={active}
      onClick={onClick}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      {children}
    </button>
  );
}

export function ProductBandVariants({ connected, onConnectedChange }: ProductBandProps) {
  const [edgeMode, setEdgeMode] = useState<GraphEdgeMode>("connected");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("core");

  const focusStoryStep = (
    nextConnected: boolean,
    nextEdgeMode: GraphEdgeMode,
    nodeId: string,
  ) => {
    onConnectedChange(nextConnected);
    setEdgeMode(nextEdgeMode);
    setSelectedNodeId(nodeId);
  };

  const isScattered = !connected;
  const isCoreLinked = connected && edgeMode === "connected" && selectedNodeId === "core";
  const isShared = connected && edgeMode === "all" && selectedNodeId === "ai";
  const isDirectives = connected && edgeMode === "connected" && selectedNodeId === "dir";

  return (
    <div className="rfz-pt">
      <header className="rfz-pt__head">
        <h2 className="rfz-pt__title">Stop starting from zero.</h2>
      </header>

      <div className="rfz-pt__canvas">
        {/* Centered graph island */}
        <div className="rfz-pt__graph-wrap">
          <M3Shape shape="sunburst" morphStyle={false} className="rfz-pt-aura rfz-pt-aura--1" />
          <M3Shape shape="cookie" morphStyle={false} className="rfz-pt-aura rfz-pt-aura--2" />
          <FragmentedToConnectedVisual
            connected={connected}
            onConnectedChange={onConnectedChange}
            edgeMode={edgeMode}
            onEdgeModeChange={setEdgeMode}
            selectedNodeId={selectedNodeId}
            onSelectNodeId={setSelectedNodeId}
          />
        </div>

        {/* Freely scattered magnetic story notes using the full section headroom */}
        <div className="rfz-pt__notes">
          <MagneticFloat
            className="rfz-pt-note rfz-pt-note--1"
            baseRotate={-3.2}
            strength={12}
            active={isScattered}
            onClick={() => focusStoryStep(false, "connected", "core")}
          >
            <M3Shape shape="clover" morphStyle={false} className="rfz-pt-note__shape" />
            <span className="rfz-pt-note__step">Today</span>
            <strong>Cold starts</strong>
            <p>Same brief. Every chat.</p>
          </MagneticFloat>

          <MagneticFloat
            className="rfz-pt-note rfz-pt-note--2"
            baseRotate={2.4}
            strength={12}
            active={isCoreLinked}
            onClick={() => focusStoryStep(true, "connected", "core")}
          >
            <M3Shape shape="cookie" morphStyle={false} className="rfz-pt-note__shape" />
            <span className="rfz-pt-note__step">Structure</span>
            <strong>One living map</strong>
            <p>Specs, rules, links intact.</p>
          </MagneticFloat>

          <MagneticFloat
            className="rfz-pt-note rfz-pt-note--3"
            baseRotate={2.8}
            strength={12}
            active={isShared}
            onClick={() => focusStoryStep(true, "all", "ai")}
          >
            <M3Shape shape="flower" morphStyle={false} className="rfz-pt-note__shape" />
            <span className="rfz-pt-note__step">Portability</span>
            <strong>Shared across AI</strong>
            <p>Switch tools. Keep context.</p>
          </MagneticFloat>

          <MagneticFloat
            className="rfz-pt-note rfz-pt-note--4"
            baseRotate={-2.2}
            strength={12}
            active={isDirectives}
            onClick={() => focusStoryStep(true, "connected", "dir")}
          >
            <M3Shape shape="clover" morphStyle={false} className="rfz-pt-note__shape" />
            <span className="rfz-pt-note__step">Control</span>
            <strong>Review-first writes</strong>
            <p>Nothing saves unapproved.</p>
          </MagneticFloat>
        </div>
      </div>
    </div>
  );
}
