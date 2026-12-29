type WordmarkProps = {
  className?: string;
  markSize?: number;
  showType?: boolean;
  accent?: string;
};

const CELL = 4;
const GAP = 1;
const STEP = CELL + GAP;
const ORIGIN_X = 4.5;
const ORIGIN_Y = 2;

// 4 x 5 modular grid forming an "R"
const BLOCKS: Array<[number, number, boolean?]> = [
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0, true],
  [0, 1],
  [3, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [3, 2],
  [0, 3],
  [2, 3],
  [0, 4],
  [3, 4],
];

export function Wordmark({
  className = "",
  markSize = 26,
  showType = true,
  accent = "var(--lilac)",
}: WordmarkProps) {
  return (
    <span className={`wordmark ${className}`.trim()}>
      <svg
        className="wordmark__mark"
        width={markSize}
        height={markSize}
        viewBox="0 0 28 28"
        aria-hidden="true"
        focusable="false"
      >
        {BLOCKS.map(([col, row, isAccent]) => (
          <rect
            key={`${col}-${row}`}
            x={ORIGIN_X + col * STEP}
            y={ORIGIN_Y + row * STEP}
            width={CELL}
            height={CELL}
            rx="1.15"
            fill={isAccent ? accent : "currentColor"}
          />
        ))}
      </svg>
      {showType ? <span className="wordmark__type">Referenzo</span> : null}
    </span>
  );
}
