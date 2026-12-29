export function HeroGraphStatic() {
  return (
    <svg
      className="graph-static"
      viewBox="0 0 600 600"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Diagram of a project context graph: requirements, architecture, decisions, design and rules connected to one project"
    >
      <g fill="none" stroke="#F1EFE9" opacity="0.16">
        <circle cx="300" cy="305" r="258" />
        <ellipse cx="300" cy="305" rx="268" ry="128" transform="rotate(-24 300 305)" />
      </g>

      <g fill="none" strokeLinecap="round">
        <path d="M300 305 C 250 260, 215 220, 178 206" stroke="#A7A79C" strokeWidth="1.4" opacity="0.6" />
        <path d="M300 305 C 345 250, 392 212, 438 184" stroke="#B9A8D8" strokeWidth="1.6" opacity="0.8" />
        <path d="M300 305 C 356 322, 406 348, 460 380" stroke="#F1EFE9" strokeWidth="1.4" opacity="0.55" />
        <path d="M300 305 C 252 342, 210 368, 172 402" stroke="#A7A79C" strokeWidth="1.4" opacity="0.6" />
        <path d="M300 305 C 308 370, 320 434, 338 494" stroke="#B9A8D8" strokeWidth="1.4" opacity="0.75" />
        <path d="M300 305 C 282 242, 272 166, 268 116" stroke="#B6C5A5" strokeWidth="1.3" opacity="0.55" />
        <path d="M178 206 C 142 152, 204 114, 268 116" stroke="#B6C5A5" strokeWidth="1.2" opacity="0.45" />
        <path d="M178 206 C 254 132, 362 116, 438 184" stroke="#A7A79C" strokeWidth="1.2" opacity="0.45" />
        <path d="M172 402 C 224 458, 282 486, 338 494" stroke="#A7A79C" strokeWidth="1.2" opacity="0.45" />
      </g>

      <g>
        <rect x="244" y="249" width="112" height="112" rx="24" fill="#F1EFE9" />
        <rect x="330" y="238" width="28" height="28" rx="6" fill="#B9A8D8" />
        <rect x="142" y="164" width="72" height="84" rx="18" fill="#B6C5A5" />
        <rect x="396" y="142" width="84" height="84" rx="20" fill="#B9A8D8" />
        <circle cx="460" cy="380" r="36" fill="#F1EFE9" />
        <circle cx="172" cy="402" r="48" fill="none" stroke="#A7A79C" strokeWidth="20" />
        <rect x="311" y="467" width="54" height="54" rx="13" fill="#B9A8D8" />
        <path d="M268 80 304 116 268 152 232 116Z" fill="#B6C5A5" />
      </g>

      <g
        fill="#F1EFE9"
        fontFamily="'Geist Mono Variable', ui-monospace, monospace"
        fontSize="11"
        letterSpacing="1.2"
        textAnchor="middle"
      >
        <text x="300" y="232" opacity="0.85">PROJECT · ATLAS</text>
        <text x="178" y="150" opacity="0.72">REQUIREMENTS</text>
        <text x="438" y="126" opacity="0.72">ARCHITECTURE</text>
        <text x="460" y="440" opacity="0.72">DECISIONS</text>
        <text x="172" y="478" opacity="0.72">DESIGN</text>
        <text x="338" y="540" opacity="0.7">RULES</text>
        <text x="268" y="66" opacity="0.7">REFERENCES</text>
      </g>

      <g fill="none" stroke="#F1EFE9" strokeWidth="1">
        <circle cx="238" cy="228" r="5" fill="#111315" />
        <circle cx="524" cy="308" r="4" fill="#B6C5A5" stroke="none" />
        <circle cx="98" cy="318" r="3" fill="#B9A8D8" stroke="none" />
      </g>
    </svg>
  );
}
