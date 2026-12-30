import type { SVGProps } from "react";

export type M3ShapeKind = "clover" | "cookie" | "arch" | "pill" | "sunburst" | "flower";

export const M3_SHAPE_PATHS: Record<M3ShapeKind, string> = {
  // 4-lobe organic clover
  clover:
    "M50,6 C68,6 72,20 79,21 C86,22 94,32 94,50 C94,68 80,72 79,79 C78,86 68,94 50,94 C32,94 28,80 21,79 C14,78 6,68 6,50 C6,32 20,28 21,21 C22,14 32,6 50,6 Z",
  // 8-scallop soft cookie
  cookie:
    "M50,4 C58,4 61,11 68,13 C75,15 82,11 86,18 C90,25 85,32 87,39 C89,46 96,49 96,57 C96,65 89,68 87,75 C85,82 89,89 82,93 C75,97 68,92 61,94 C54,96 51,98 43,96 C36,94 31,90 25,90 C18,90 11,86 9,79 C7,72 13,65 11,58 C9,51 3,47 5,39 C7,31 14,28 16,21 C18,14 23,8 30,8 C37,8 42,4 50,4 Z",
  // Expressive cathedral arch
  arch: "M50,6 C76,6 92,26 92,52 L92,88 C92,92 88,94 84,94 L16,94 C12,94 8,92 8,88 L8,52 C8,26 24,6 50,6 Z",
  // Stadium pill rotated soft blob
  pill: "M28,16 L72,16 C87,16 96,30 96,50 C96,70 87,84 72,84 L28,84 C13,84 4,70 4,50 C4,30 13,16 28,16 Z",
  // Geometric starburst
  sunburst:
    "M50,3 L59,19 L76,10 L74,29 L93,31 L81,46 L94,61 L75,66 L80,84 L61,79 L54,96 L43,80 L25,88 L28,69 L9,64 L22,49 L8,35 L27,30 L22,12 L40,18 Z",
  // Soft 6-petal flower
  flower:
    "M50,5 C62,5 68,16 74,22 C83,24 94,31 94,43 C94,54 86,59 83,66 C81,76 74,89 62,92 C53,94 46,88 39,88 C30,88 18,86 12,75 C6,64 11,56 9,48 C6,39 8,24 19,18 C29,12 38,5 50,5 Z",
};

interface M3ShapeProps extends SVGProps<SVGSVGElement> {
  shape: M3ShapeKind;
  morphStyle?: boolean;
}

export function M3Shape({ shape, morphStyle = true, className, style, ...rest }: M3ShapeProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true" {...rest}>
      <path
        d={M3_SHAPE_PATHS[shape]}
        style={
          morphStyle
            ? {
                transition:
                  "d var(--md-sys-motion-duration-long) var(--md-sys-spring-spatial), fill var(--md-sys-motion-duration-long) var(--md-sys-spring-effects)",
              }
            : undefined
        }
      />
    </svg>
  );
}
