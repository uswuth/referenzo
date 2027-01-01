export type ExpressiveShapeKind =
  | "clover"
  | "cookie"
  | "arch"
  | "pill"
  | "sunburst"
  | "flower"
  | "squircle"
  | "soft-burst"
  | "gem"
  | "bun";

export type ExpressiveShapeTone =
  | "current"
  | "primary"
  | "primary-container"
  | "secondary"
  | "secondary-container"
  | "tertiary"
  | "tertiary-container"
  | "surface-high"
  | "surface-highest";

export const EXPRESSIVE_SHAPE_PATHS: Record<ExpressiveShapeKind, string> = {
  // 4-lobe organic clover
  clover:
    "M50,6 C68,6 72,20 79,21 C86,22 94,32 94,50 C94,68 80,72 79,79 C78,86 68,94 50,94 C32,94 28,80 21,79 C14,78 6,68 6,50 C6,32 20,28 21,21 C22,14 32,6 50,6 Z",
  // 8-scallop soft cookie
  cookie:
    "M50,4 C58,4 61,11 68,13 C75,15 82,11 86,18 C90,25 85,32 87,39 C89,46 96,49 96,57 C96,65 89,68 87,75 C85,82 89,89 82,93 C75,97 68,92 61,94 C54,96 51,98 43,96 C36,94 31,90 25,90 C18,90 11,86 9,79 C7,72 13,65 11,58 C9,51 3,47 5,39 C7,31 14,28 16,21 C18,14 23,8 30,8 C37,8 42,4 50,4 Z",
  // Expressive cathedral arch
  arch:
    "M50,6 C76,6 92,26 92,52 L92,88 C92,92 88,94 84,94 L16,94 C12,94 8,92 8,88 L8,52 C8,26 24,6 50,6 Z",
  // Stadium pill container
  pill:
    "M28,16 L72,16 C87,16 96,30 96,50 C96,70 87,84 72,84 L28,84 C13,84 4,70 4,50 C4,30 13,16 28,16 Z",
  // Sharp geometric starburst badge
  sunburst:
    "M50,3 L59,19 L76,10 L74,29 L93,31 L81,46 L94,61 L75,66 L80,84 L61,79 L54,96 L43,80 L25,88 L28,69 L9,64 L22,49 L8,35 L27,30 L22,12 L40,18 Z",
  // Soft 6-petal flower
  flower:
    "M50,5 C62,5 68,16 74,22 C83,24 94,31 94,43 C94,54 86,59 83,66 C81,76 74,89 62,92 C53,94 46,88 39,88 C30,88 18,86 12,75 C6,64 11,56 9,48 C6,39 8,24 19,18 C29,12 38,5 50,5 Z",
  // Smooth continuous superellipse (squircle)
  squircle:
    "M50,5 C82,5 95,18 95,50 C95,82 82,95 50,95 C18,95 5,82 5,50 C5,18 18,5 50,5 Z",
  // 12-lobe soft rounded burst
  "soft-burst":
    "M50,4 C56,4 60,12 66,14 C72,16 80,12 85,17 C90,22 86,30 88,36 C90,42 96,46 96,52 C96,58 90,62 88,68 C86,74 90,82 85,87 C80,92 72,88 66,90 C60,92 56,96 50,96 C44,96 40,92 34,90 C28,88 20,92 15,87 C10,82 14,74 12,68 C10,62 4,58 4,52 C4,46 10,42 12,36 C14,30 10,22 15,17 C20,12 28,16 34,14 C40,12 44,4 50,4 Z",
  // Faceted soft gem
  gem:
    "M50,6 L84,26 C89,29 92,35 92,41 L92,59 C92,65 89,71 84,74 L50,94 C47,96 43,96 40,94 L16,74 C11,71 8,65 8,59 L8,41 C8,35 11,29 16,26 L40,6 C43,4 47,4 50,6 Z",
  // Double-rounded organic bun
  bun:
    "M50,12 C74,12 92,24 92,42 C92,52 86,58 86,62 C86,76 72,88 50,88 C28,88 14,76 14,62 C14,58 8,52 8,42 C8,24 26,12 50,12 Z",
};
