import { useEffect, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";

type AsciiFigureProps = {
  label: string;
  variant?: "graph" | "flow";
  className?: string;
};

const GRAPH_FRAMES = [
  [
    "    [project]───────────[context]",
    "      /   \\                 \\",
    " [rules]   [nodes]──────[refs] \\",
    "      \\     |   \\        |     [ai]",
    "       \\    |    \\       |    /",
    "        [decisions]────[tasks]",
  ].join("\n"),
  [
    "    [project]───────────[context]",
    "      /   \\               · \\",
    " [rules] · [nodes]──────[refs] \\",
    "      \\     |   \\        |     [ai]",
    "       \\    |    ·       |    /",
    "        [decisions]────[tasks]",
  ].join("\n"),
  [
    "    [project]───────────[context]",
    "      / · \\                 \\",
    " [rules]   [nodes]······[refs] \\",
    "      \\     |   \\        ·     [ai]",
    "       ·    |    \\       |    /",
    "        [decisions]────[tasks]",
  ].join("\n"),
];

const FLOW_FRAMES = [
  [
    "input ──▶ structure ──▶ context ──▶ mcp",
    "             │            │         │",
    "             └────── review ◀──────┘",
  ].join("\n"),
  [
    "input ──▶ structure ──▶ context ──▶ mcp",
    "             │          · │         │",
    "             └────── review ◀······┘",
  ].join("\n"),
  [
    "input ──▶ structure ──▶ context ──▶ mcp",
    "           · │            │       · │",
    "             └······ review ◀──────┘",
  ].join("\n"),
];

export function AsciiFigure({ label, variant = "graph", className = "" }: AsciiFigureProps) {
  const frames = variant === "flow" ? FLOW_FRAMES : GRAPH_FRAMES;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => setIndex((v) => (v + 1) % frames.length), 1400);
    return () => window.clearInterval(id);
  }, [frames.length]);

  return (
    <figure className={`ascii-figure ${className}`.trim()} aria-label={label}>
      <div className="ascii-figure__head mono-label">
        <span>{label}</span>
        <span>ASCII / live</span>
      </div>
      <pre className="ascii-figure__art">{frames[index]}</pre>
    </figure>
  );
}
