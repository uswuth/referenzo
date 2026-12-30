/**
 * Matched-segment M3 Expressive SVG shape generator & interpolator.
 *
 * Every shape is sampled at the exact same number of clockwise polar angles
 * starting from top-center (-PI/2), then converted into a smooth closed
 * Catmull-Rom -> cubic Bezier path. Because all shapes share identical point
 * counts and winding order, morphing works seamlessly in every browser with
 * zero twisting, zero snapping, and zero React re-renders per frame.
 */

export type MorphShapeName = "clover" | "flower" | "cookie";

export interface MorphPoint {
  x: number;
  y: number;
}

const SAMPLE_COUNT = 48;
const CX = 50;
const CY = 50;

function samplePolar(radiusAt: (theta: number) => number): MorphPoint[] {
  const pts: MorphPoint[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const theta = -Math.PI / 2 + (i / SAMPLE_COUNT) * Math.PI * 2;
    const r = radiusAt(theta);
    pts.push({
      x: CX + Math.cos(theta) * r,
      y: CY + Math.sin(theta) * r,
    });
  }
  return pts;
}

/** Smooth soft-crest wave for authentic M3 Expressive organic lobes. */
function softWave(theta: number, lobes: number, phase = 0): number {
  const c = Math.cos(lobes * theta + phase);
  return Math.sign(c) * Math.pow(Math.abs(c), 0.78);
}



export const MORPH_SHAPE_POINTS: Record<MorphShapeName, MorphPoint[]> = {
  // 4-lobe organic M3 clover (diagonal balance)
  clover: samplePolar((theta) => 38.5 + 8.5 * softWave(theta, 4, Math.PI)),
  // Soft 6-petal M3 flower
  flower: samplePolar((theta) => 39.2 + 6.8 * softWave(theta, 6, 0)),
  // 9-scallop M3 soft cookie
  cookie: samplePolar((theta) => 40.5 + 4.4 * softWave(theta, 9, 0)),
};

export const MORPH_SEQUENCE: MorphShapeName[] = ["clover", "flower", "cookie"];

/** Converts a closed ring of points into a smooth cubic Bezier SVG path string. */
export function pointsToSmoothPath(points: MorphPoint[]): string {
  const n = points.length;
  if (n < 3) return "";

  const tension = 1 / 6;
  const f = (v: number) => v.toFixed(2);
  let d = `M${f(points[0].x)},${f(points[0].y)}`;

  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];

    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = p1.y + (p2.y - p0.y) * tension;
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(p2.x)},${f(p2.y)}`;
  }

  return `${d} Z`;
}

/** Linearly interpolates two matched point rings and returns a smooth SVG path. */
export function interpolateMorphPath(
  from: MorphPoint[],
  to: MorphPoint[],
  t: number,
  outBuffer?: MorphPoint[],
): string {
  const buf = outBuffer ?? new Array<MorphPoint>(from.length);
  for (let i = 0; i < from.length; i++) {
    const a = from[i];
    const b = to[i];
    if (!buf[i]) buf[i] = { x: 0, y: 0 };
    buf[i].x = a.x + (b.x - a.x) * t;
    buf[i].y = a.y + (b.y - a.y) * t;
  }
  return pointsToSmoothPath(buf);
}
