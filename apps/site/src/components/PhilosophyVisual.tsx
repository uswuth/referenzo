import { useMediaQuery } from "@/lib/useMediaQuery";

function MiniProjectGlyph({ light = true }: { light?: boolean }) {
  const main = light ? "#F1EFE9" : "#111315";
  return (
    <g>
      <path
        d="M0 12 L26 4 M0 12 L18 28 M26 4 L18 28"
        stroke={main}
        strokeOpacity="0.4"
        strokeWidth="1.2"
        fill="none"
      />
      <circle cx="0" cy="12" r="4.5" fill={main} />
      <circle cx="26" cy="4" r="4.5" fill="#B9A8D8" />
      <circle cx="18" cy="28" r="4.5" fill="#B6C5A5" />
    </g>
  );
}

function DesktopComposition() {
  return (
    <svg
      viewBox="0 0 1200 548"
      className="philosophy__svg"
      role="img"
      aria-label="Abstract diagram of a connected project: project, context, relationships, rules, context space, references, decisions and open structure linked together."
    >
      <defs>
        <pattern
          id="philStripesD"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="14" height="14" fill="#B9A8D8" />
          <rect width="5" height="14" fill="#111315" opacity="0.2" />
        </pattern>
      </defs>

      <text x="70" y="40" className="phil-caption">
        Fig. 01 — A connected project
      </text>
      <text x="1130" y="40" textAnchor="end" className="phil-caption">
        Structure · relationships · rules
      </text>

      {/* Connectors */}
      <g className="phil-lines">
        <path d="M226 216 H 262" data-draw />
        <path d="M386 178 C 400 178, 392 150, 404 150" data-draw />
        <path d="M556 150 H 620" data-draw />
        <path d="M930 150 H 1000" data-draw />
        <path d="M148 312 V 366 Q148 390 172 390 H 456" data-draw />
        <path d="M324 320 C 324 372, 380 358, 456 358" data-draw />
        <path d="M790 230 V 296" data-draw />
        <path d="M756 372 H 694" data-draw />
        <path d="M906 372 H 966" data-draw />
        <path d="M1070 284 V 316" data-draw />
        <path d="M480 226 C 480 272, 520 280, 548 306" data-draw />
      </g>

      {/* 01 Project */}
      <g className="phil-block">
        <rect x="70" y="120" width="156" height="192" rx="26" fill="#111315" />
        <g transform="translate(96 146)">
          <MiniProjectGlyph />
        </g>
        <text x="94" y="290" className="phil-tag phil-tag--paper">
          01 / Project
        </text>
      </g>

      {/* 02 Context */}
      <g className="phil-block">
        <rect x="262" y="76" width="124" height="244" rx="24" fill="#B6C5A5" />
        <text x="282" y="102" className="phil-tag">
          02 / Context
        </text>
        <rect x="282" y="234" width="84" height="8" rx="4" fill="#111315" opacity="0.28" />
        <rect x="282" y="250" width="58" height="8" rx="4" fill="#111315" opacity="0.2" />
        <rect x="282" y="266" width="72" height="8" rx="4" fill="#111315" opacity="0.28" />
        <rect x="282" y="282" width="46" height="8" rx="4" fill="#111315" opacity="0.16" />
      </g>

      {/* 03 Relationships */}
      <g className="phil-block">
        <circle cx="480" cy="150" r="76" fill="#B9A8D8" />
        <path
          d="M454 150 H 506"
          stroke="#111315"
          strokeWidth="1.4"
          strokeDasharray="3 5"
          fill="none"
        />
        <circle cx="454" cy="150" r="7" fill="#111315" />
        <circle cx="506" cy="150" r="7" fill="#F1EFE9" />
        <circle cx="480" cy="118" r="4" fill="#111315" opacity="0.45" />
        <text x="480" y="254" textAnchor="middle" className="phil-caption">
          03 / Relationships
        </text>
      </g>

      {/* 04 Rules */}
      <g className="phil-block">
        <rect
          x="620"
          y="76"
          width="310"
          height="154"
          rx="22"
          fill="#F1EFE9"
          stroke="#111315"
          strokeOpacity="0.2"
          strokeWidth="1.4"
        />
        <text x="646" y="104" className="phil-tag">
          04 / Rules
        </text>
        <rect x="646" y="124" width="46" height="26" rx="13" fill="#B6C5A5" />
        <text x="669" y="140.5" textAnchor="middle" className="phil-pill">
          Do
        </text>
        <text x="706" y="141" className="phil-sans">
          Keep context attached
        </text>
        <rect x="646" y="160" width="64" height="26" rx="13" fill="#A7A79C" />
        <text x="678" y="176.5" textAnchor="middle" className="phil-pill">
          Don&rsquo;t
        </text>
        <text x="724" y="177" className="phil-sans">
          Duplicate the source
        </text>
        <circle cx="898" cy="198" r="9" fill="#111315" opacity="0.1" />
        <path d="M894 198 H 902 M898 194 V 202" stroke="#111315" strokeWidth="1.2" />
      </g>

      {/* 05 Context space */}
      <g className="phil-block">
        <rect x="456" y="306" width="238" height="170" rx="26" fill="#111315" />
        <text x="480" y="336" className="phil-tag phil-tag--paper">
          05 / Context space
        </text>
        <path
          d="M504 404 L556 378 M504 404 L600 414 M556 378 L646 390 M600 414 L646 390 M556 378 L600 414"
          stroke="#F1EFE9"
          strokeOpacity="0.4"
          strokeWidth="1.2"
          fill="none"
        />
        <circle cx="504" cy="404" r="7" fill="#F1EFE9" />
        <circle cx="556" cy="378" r="5.5" fill="#B6C5A5" />
        <circle cx="600" cy="414" r="6" fill="#B9A8D8" />
        <circle cx="646" cy="390" r="6.5" fill="none" stroke="#F1EFE9" strokeWidth="1.6" />
        <circle cx="504" cy="404" r="14" fill="none" stroke="#F1EFE9" strokeOpacity="0.18" />
      </g>

      {/* 06 References */}
      <g className="phil-block">
        <rect x="1000" y="88" width="140" height="196" rx="24" fill="url(#philStripesD)" />
        <rect x="1018" y="234" width="104" height="32" rx="16" fill="#F1EFE9" />
        <text x="1070" y="254" textAnchor="middle" className="phil-tag">
          06 / Refs
        </text>
        <path
          d="M1062 116 L1102 116 M1062 137 L1088 137 M1062 158 L1096 158"
          stroke="#111315"
          strokeOpacity="0.55"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>

      {/* 07 Decisions */}
      <g className="phil-block">
        <rect x="756" y="296" width="150" height="150" rx="24" fill="#B6C5A5" />
        <text x="778" y="324" className="phil-tag">
          07 / Decisions
        </text>
        <circle cx="782" cy="354" r="3.5" fill="#111315" />
        <rect x="794" y="349" width="80" height="8" rx="4" fill="#111315" opacity="0.28" />
        <circle cx="782" cy="374" r="3.5" fill="#111315" />
        <rect x="794" y="369" width="58" height="8" rx="4" fill="#111315" opacity="0.2" />
        <circle cx="782" cy="394" r="3.5" fill="#111315" />
        <rect x="794" y="389" width="70" height="8" rx="4" fill="#111315" opacity="0.82" />
        <circle cx="782" cy="414" r="3.5" fill="#111315" />
        <rect x="794" y="409" width="44" height="8" rx="4" fill="#111315" opacity="0.2" />
      </g>

      {/* 08 Open */}
      <g className="phil-block">
        <rect x="966" y="316" width="176" height="156" rx="24" fill="#B9A8D8" />
        <rect x="1044" y="356" width="20" height="68" rx="6" fill="#111315" />
        <rect x="1020" y="380" width="68" height="20" rx="6" fill="#111315" />
        <text x="990" y="450" className="phil-tag">
          08 / Open
        </text>
      </g>

      {/* Small anchor mark */}
      <circle cx="748" cy="266" r="5" fill="#111315" opacity="0.25" />
    </svg>
  );
}

function MobileComposition() {
  return (
    <svg
      viewBox="0 0 400 700"
      className="philosophy__svg"
      role="img"
      aria-label="Abstract diagram of a connected project: project, context, relationships, rules, context space, references, decisions and open structure linked together."
    >
      <defs>
        <pattern
          id="philStripesM"
          width="12"
          height="12"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="12" height="12" fill="#B9A8D8" />
          <rect width="4.5" height="12" fill="#111315" opacity="0.2" />
        </pattern>
      </defs>

      <text x="24" y="28" className="phil-caption">
        Fig. 01 — A connected project
      </text>

      <g className="phil-lines">
        <path d="M174 122 H 194" data-draw />
        <path d="M80 198 C 80 248, 135 240, 135 280" data-draw />
        <path d="M280 160 C 304 190, 300 224, 310 242" data-draw />
        <path d="M310 366 C 310 420, 322 430, 322 460" data-draw />
        <path d="M135 420 V 460" data-draw />
        <path d="M254 526 H 268" data-draw />
        <path d="M322 592 V 612" data-draw />
        <path d="M104 592 V 612" data-draw />
        <path d="M184 644 H 200" data-draw />
      </g>

      {/* 01 Project */}
      <g className="phil-block">
        <rect x="24" y="48" width="150" height="150" rx="22" fill="#111315" />
        <g transform="translate(52 82) scale(1.1)">
          <MiniProjectGlyph />
        </g>
        <text x="46" y="174" className="phil-tag phil-tag--paper">
          01 / Project
        </text>
      </g>

      {/* 02 Context */}
      <g className="phil-block">
        <rect x="194" y="48" width="86" height="210" rx="20" fill="#B6C5A5" />
        <text x="210" y="74" className="phil-tag phil-tag--sm">
          02 / Context
        </text>
        <rect x="210" y="168" width="54" height="6" rx="3" fill="#111315" opacity="0.28" />
        <rect x="210" y="182" width="36" height="6" rx="3" fill="#111315" opacity="0.2" />
        <rect x="210" y="196" width="46" height="6" rx="3" fill="#111315" opacity="0.28" />
        <rect x="210" y="210" width="28" height="6" rx="3" fill="#111315" opacity="0.16" />
      </g>

      {/* 03 Relationships */}
      <g className="phil-block">
        <circle cx="310" cy="304" r="62" fill="#B9A8D8" />
        <path
          d="M290 304 H 330"
          stroke="#111315"
          strokeWidth="1.3"
          strokeDasharray="3 4"
          fill="none"
        />
        <circle cx="290" cy="304" r="6" fill="#111315" />
        <circle cx="330" cy="304" r="6" fill="#F1EFE9" />
        <text x="300" y="390" textAnchor="middle" className="phil-caption">
          03 / Relationships
        </text>
      </g>

      {/* 04 Rules */}
      <g className="phil-block">
        <rect
          x="24"
          y="280"
          width="230"
          height="140"
          rx="20"
          fill="#F1EFE9"
          stroke="#111315"
          strokeOpacity="0.2"
          strokeWidth="1.3"
        />
        <text x="44" y="306" className="phil-tag">
          04 / Rules
        </text>
        <rect x="44" y="324" width="38" height="22" rx="11" fill="#B6C5A5" />
        <text x="63" y="338.5" textAnchor="middle" className="phil-pill phil-pill--sm">
          Do
        </text>
        <text x="92" y="339" className="phil-sans phil-sans--sm">
          Keep context attached
        </text>
        <rect x="44" y="354" width="54" height="22" rx="11" fill="#A7A79C" />
        <text x="71" y="368.5" textAnchor="middle" className="phil-pill phil-pill--sm">
          Don&rsquo;t
        </text>
        <text x="108" y="369" className="phil-sans phil-sans--sm">
          Duplicate the source
        </text>
      </g>

      {/* 05 Context space */}
      <g className="phil-block">
        <rect x="24" y="460" width="230" height="132" rx="22" fill="#111315" />
        <text x="44" y="486" className="phil-tag phil-tag--paper">
          05 / Context space
        </text>
        <path
          d="M66 548 L108 526 M66 548 L142 556 M108 526 L176 538 M142 556 L176 538"
          stroke="#F1EFE9"
          strokeOpacity="0.4"
          strokeWidth="1.2"
          fill="none"
        />
        <circle cx="66" cy="548" r="6" fill="#F1EFE9" />
        <circle cx="108" cy="526" r="4.5" fill="#B6C5A5" />
        <circle cx="142" cy="556" r="5" fill="#B9A8D8" />
        <circle cx="176" cy="538" r="5.5" fill="none" stroke="#F1EFE9" strokeWidth="1.5" />
      </g>

      {/* 07 Decisions */}
      <g className="phil-block">
        <rect x="268" y="460" width="108" height="132" rx="20" fill="#B6C5A5" />
        <text x="284" y="486" className="phil-tag phil-tag--sm">
          07 / Decisions
        </text>
        <circle cx="288" cy="512" r="3" fill="#111315" />
        <rect x="298" y="508" width="58" height="7" rx="3.5" fill="#111315" opacity="0.28" />
        <circle cx="288" cy="530" r="3" fill="#111315" />
        <rect x="298" y="526" width="42" height="7" rx="3.5" fill="#111315" opacity="0.2" />
        <circle cx="288" cy="548" r="3" fill="#111315" />
        <rect x="298" y="544" width="50" height="7" rx="3.5" fill="#111315" opacity="0.82" />
        <circle cx="288" cy="566" r="3" fill="#111315" />
        <rect x="298" y="562" width="32" height="7" rx="3.5" fill="#111315" opacity="0.2" />
      </g>

      {/* 06 References */}
      <g className="phil-block">
        <rect x="24" y="612" width="160" height="64" rx="18" fill="url(#philStripesM)" />
        <rect x="40" y="630" width="128" height="28" rx="14" fill="#F1EFE9" />
        <text x="104" y="648" textAnchor="middle" className="phil-tag">
          06 / References
        </text>
      </g>

      {/* 08 Open */}
      <g className="phil-block">
        <rect x="200" y="612" width="176" height="64" rx="18" fill="#B9A8D8" />
        <rect x="278" y="624" width="12" height="40" rx="4" fill="#111315" />
        <rect x="264" y="638" width="40" height="12" rx="4" fill="#111315" />
        <text x="306" y="648" className="phil-tag">
          08 / Open
        </text>
      </g>
    </svg>
  );
}

export function PhilosophyVisual() {
  const mobile = useMediaQuery("(max-width: 760px)");
  return (
    <div
      className={`philosophy__visual${mobile ? " philosophy__visual--mobile" : ""}`}
      data-reveal="fade"
      data-draw-scope
      data-parallax-scope
    >
      {mobile ? <MobileComposition /> : <DesktopComposition />}
    </div>
  );
}
