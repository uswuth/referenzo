import { Line, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import * as THREE from "three";
import {
  GRAPH_EDGES,
  GRAPH_NODES,
  NODE_BY_ID,
  NODE_HEX,
  type GraphNode,
  type GraphNodeId,
} from "./graph-data";

export type GraphInteraction = {
  dragX: number;
  dragY: number;
  moved: boolean;
};

type Graph3DProps = {
  selected: GraphNodeId | null;
  onSelect: (id: GraphNodeId | null) => void;
  interactionRef: RefObject<GraphInteraction>;
  paused?: boolean;
};

const EDGE_SAMPLES = 30;
const BASE_EDGE_COLOR = "#8f9288";

function useEdgeCurves() {
  return useMemo(
    () =>
      GRAPH_EDGES.map((edge) => {
        const from = new THREE.Vector3(...NODE_BY_ID[edge.from].position);
        const to = new THREE.Vector3(...NODE_BY_ID[edge.to].position);
        const mid = from.clone().add(to).multiplyScalar(0.5);
        const dir = to.clone().sub(from);
        const bend = edge.bend ?? 0.25;
        const control = mid
          .clone()
          .add(new THREE.Vector3(-dir.y * bend, dir.x * bend, edge.zBend ?? 0.12));
        const curve = new THREE.QuadraticBezierCurve3(from, control, to);
        return {
          edge,
          curve,
          points: curve.getPoints(EDGE_SAMPLES),
          accent: NODE_HEX[NODE_BY_ID[edge.from].color],
        };
      }),
    [],
  );
}

function EdgePacket({
  curve,
  color,
  phase,
  speed,
}: {
  curve: THREE.QuadraticBezierCurve3;
  color: string;
  phase: number;
  speed: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const point = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = (clock.elapsedTime * speed + phase) % 1;
    curve.getPoint(t, point);
    mesh.position.copy(point);
    const edgeFade = Math.sin(Math.PI * t);
    mesh.scale.setScalar(0.55 + edgeFade * 0.55);
    const material = mesh.material as THREE.MeshBasicMaterial;
    material.opacity = 0.35 + edgeFade * 0.6;
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.045, 12, 12]} />
      <meshBasicMaterial color={color} transparent opacity={0.7} depthWrite={false} />
    </mesh>
  );
}

function GraphNodeMesh({
  node,
  selected,
  hovered,
  onSelect,
  onHover,
  interactionRef,
}: {
  node: GraphNode;
  selected: boolean;
  hovered: boolean;
  onSelect: (id: GraphNodeId) => void;
  onHover: (id: GraphNodeId | null) => void;
  interactionRef: RefObject<GraphInteraction>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const gl = useThree((state) => state.gl);
  const hex = NODE_HEX[node.color];
  const [w, h, d] =
    typeof node.size === "number"
      ? [node.size, node.size, node.size]
      : node.size;

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const targetScale = selected ? 1.11 : hovered ? 1.06 : 1;
    const scale = THREE.MathUtils.damp(group.scale.x, targetScale, 8, delta);
    group.scale.setScalar(scale);

    if (node.shape === "torus") {
      group.rotation.y = clock.elapsedTime * 0.16 + 0.4;
      group.rotation.x = 0.9 + Math.sin(clock.elapsedTime * 0.3) * 0.06;
    } else if (node.shape === "octa") {
      group.rotation.y = clock.elapsedTime * 0.22;
      group.rotation.x = 0.35;
    } else {
      group.rotation.y = Math.sin(clock.elapsedTime * 0.22 + node.position[0]) * 0.14;
      group.rotation.x = Math.sin(clock.elapsedTime * 0.18 + node.position[1]) * 0.08;
    }
  });

  const handleOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHover(node.id);
    gl.domElement.style.cursor = "pointer";
  };

  const handleOut = () => {
    onHover(null);
    gl.domElement.style.cursor = "grab";
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (interactionRef.current?.moved) return;
    onSelect(node.id);
  };

  return (
    <group ref={groupRef} position={node.position}>
      <mesh
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        {node.shape === "box" ? (
          <RoundedBox
            args={[w, h, d]}
            radius={Math.min(w, h, d) * 0.22}
            smoothness={4}
          >
            <meshStandardMaterial color={hex} roughness={0.36} metalness={0.08} />
          </RoundedBox>
        ) : node.shape === "sphere" ? (
          <>
            <sphereGeometry args={[w, 48, 32]} />
            <meshStandardMaterial color={hex} roughness={0.34} metalness={0.06} />
          </>
        ) : node.shape === "torus" ? (
          <>
            <torusGeometry args={[w, 0.16, 28, 72]} />
            <meshStandardMaterial color={hex} roughness={0.42} metalness={0.12} />
          </>
        ) : (
          <>
            <octahedronGeometry args={[w, 0]} />
            <meshStandardMaterial
              color={hex}
              roughness={0.4}
              metalness={0.1}
              flatShading
            />
          </>
        )}
      </mesh>

      {node.id === "project" ? (
        <mesh position={[0.43, 0.43, 0.56]}>
          <boxGeometry args={[0.26, 0.26, 0.26]} />
          <meshStandardMaterial color="#B9A8D8" roughness={0.36} metalness={0.08} />
        </mesh>
      ) : null}
    </group>
  );
}

function CameraRig() {
  const camera = useThree((state) => state.camera);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);

  useEffect(() => {
    const aspect = width / Math.max(height, 1);
    const fit = THREE.MathUtils.clamp(0.98 / aspect, 1, 1.6);
    camera.position.set(0, 0.1, 9.2 * fit);
    camera.lookAt(0, 0, 0);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.updateProjectionMatrix();
    }
  }, [camera, width, height]);

  return null;
}

type GraphSceneProps = Graph3DProps & {
  rootRef: RefObject<THREE.Group | null>;
  hovered: GraphNodeId | null;
  onHover: Dispatch<SetStateAction<GraphNodeId | null>>;
};

function GraphScene({
  selected,
  onSelect,
  interactionRef,
  paused = false,
  rootRef,
  hovered,
  onHover,
}: GraphSceneProps) {
  const pointer = useThree((state) => state.pointer);
  const curves = useEdgeCurves();

  const active = hovered ?? selected;

  const packets = useMemo(() => {
    const highlighted = curves.filter(
      ({ edge }) =>
        active !== null && (edge.from === active || edge.to === active),
    );
    if (highlighted.length) {
      return highlighted.flatMap(({ curve, accent }, index) => [
        { curve, color: accent, phase: index * 0.37, speed: 0.19, key: `${index}-a` },
        { curve, color: accent, phase: index * 0.37 + 0.5, speed: 0.19, key: `${index}-b` },
      ]);
    }
    return curves
      .filter(({ edge }) =>
        ["requirements", "architecture", "decisions", "design"].includes(
          edge.to,
        ),
      )
      .map(({ curve, accent }, index) => ({
        curve,
        color: index % 2 === 0 ? accent : "#F1EFE9",
        phase: index * 0.27,
        speed: 0.14,
        key: `${index}-ambient`,
      }));
  }, [active, curves]);

  useFrame(({ clock }, delta) => {
    const root = rootRef.current;
    if (!root || paused) return;
    const interaction = interactionRef.current;
    const t = clock.elapsedTime;
    const idleY = Math.sin(t * 0.13) * 0.055;
    const idleX = Math.sin(t * 0.17) * 0.02;
    const targetY =
      (interaction?.dragX ?? 0) + pointer.x * 0.26 + idleY;
    const targetX = THREE.MathUtils.clamp(
      (interaction?.dragY ?? 0) - pointer.y * 0.16 + idleX,
      -0.5,
      0.5,
    );

    root.rotation.y = THREE.MathUtils.damp(root.rotation.y, targetY, 3.2, delta);
    root.rotation.x = THREE.MathUtils.damp(root.rotation.x, targetX, 3.2, delta);
    root.position.y = Math.sin(t * 0.46) * 0.045;
  });

  return (
    <>
      <ambientLight intensity={0.85} />
      <directionalLight position={[4, 6, 6]} intensity={2.5} color="#fff6e8" />
      <directionalLight position={[-5, -2, 4]} intensity={0.7} color="#b9a8d8" />
      <pointLight position={[-4, 1.5, 3]} intensity={12} color="#b6c5a5" />
      <pointLight position={[3.5, -2.5, 2]} intensity={10} color="#b9a8d8" />

      <group rotation={[1.18, 0.16, 0.32]}>
        <mesh>
          <torusGeometry args={[3.3, 0.007, 8, 140]} />
          <meshBasicMaterial color="#F1EFE9" transparent opacity={0.15} />
        </mesh>
      </group>
      <group rotation={[-1.02, 0.34, 0.18]}>
        <mesh>
          <torusGeometry args={[2.85, 0.006, 8, 120]} />
          <meshBasicMaterial color="#F1EFE9" transparent opacity={0.1} />
        </mesh>
      </group>

      <group ref={rootRef}>
        {curves.map(({ edge, points, accent }) => {
          const highlighted =
            active !== null && (edge.from === active || edge.to === active);
          return (
            <Line
              key={`${edge.from}-${edge.to}`}
              points={points}
              color={highlighted ? accent : BASE_EDGE_COLOR}
              lineWidth={highlighted ? 1.75 : 1.1}
              transparent
              opacity={highlighted ? 0.95 : active !== null ? 0.2 : 0.42}
              depthWrite={false}
            />
          );
        })}

        {packets.map((packet) => (
          <EdgePacket
            key={packet.key}
            curve={packet.curve}
            color={packet.color}
            phase={packet.phase}
            speed={packet.speed}
          />
        ))}

        {GRAPH_NODES.map((node) => (
          <GraphNodeMesh
            key={node.id}
            node={node}
            selected={selected === node.id}
            hovered={hovered === node.id}
            onSelect={(id) => onSelect(selected === id ? null : id)}
            onHover={onHover}
            interactionRef={interactionRef}
          />
        ))}
      </group>
    </>
  );
}

function LabelProjector({
  rootRef,
  labelRefs,
  visibleIds,
}: {
  rootRef: RefObject<THREE.Group | null>;
  labelRefs: RefObject<Record<string, HTMLDivElement | null>>;
  visibleIds: Set<GraphNodeId>;
}) {
  const camera = useThree((state) => state.camera);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const point = useMemo(() => new THREE.Vector3(), []);

  const update = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    root.updateWorldMatrix(true, false);

    for (const node of GRAPH_NODES) {
      const el = labelRefs.current[node.id];
      if (!el) continue;

      point.set(
        node.position[0],
        node.position[1] + node.labelOffset,
        node.position[2],
      );
      root.localToWorld(point);
      point.project(camera);

      const x = (point.x * 0.5 + 0.5) * width;
      const y = (-point.y * 0.5 + 0.5) * height;

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.style.opacity = visibleIds.has(node.id) ? "1" : "0";
    }
  }, [camera, height, labelRefs, point, rootRef, visibleIds, width]);

  useFrame(update);

  useLayoutEffect(() => {
    update();
  }, [update]);

  return null;
}

export default function Graph3D(props: Graph3DProps) {
  const { paused = false, selected } = props;
  const [hovered, setHovered] = useState<GraphNodeId | null>(null);
  const rootRef = useRef<THREE.Group>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const active = hovered ?? selected;

  const visibleIds = useMemo(() => {
    const ids = new Set<GraphNodeId>();
    for (const node of GRAPH_NODES) {
      const connected =
        active !== null &&
        GRAPH_EDGES.some(
          (edge) =>
            (edge.from === active && edge.to === node.id) ||
            (edge.to === active && edge.from === node.id),
        );
      if (
        node.showLabel ||
        node.id === selected ||
        node.id === hovered ||
        connected
      ) {
        ids.add(node.id);
      }
    }
    return ids;
  }, [active, hovered, selected]);

  return (
    <>
      <Canvas
        className="graph-canvas"
        dpr={[1, 1.75]}
        frameloop={paused ? "never" : "always"}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        camera={{ position: [0, 0.1, 9.2], fov: 36, near: 0.1, far: 80 }}
        onPointerMissed={() => props.onSelect(null)}
        style={{ touchAction: "pan-y" }}
        aria-label="Interactive 3D context graph with project nodes connected around a central project root"
        role="img"
      >
        <CameraRig />
        <GraphScene
          {...props}
          rootRef={rootRef}
          hovered={hovered}
          onHover={setHovered}
        />
        <LabelProjector
          rootRef={rootRef}
          labelRefs={labelRefs}
          visibleIds={visibleIds}
        />
      </Canvas>

      <div className="graph-labels" aria-hidden="true">
        {GRAPH_NODES.map((node) => (
          <div
            key={node.id}
            ref={(el) => {
              labelRefs.current[node.id] = el;
            }}
            className="graph-label-anchor"
            data-visible={visibleIds.has(node.id) ? "true" : "false"}
          >
            <span
              className={`graph-label${
                node.id === selected || node.id === hovered ? " is-active" : ""
              }`}
            >
              {node.label}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
