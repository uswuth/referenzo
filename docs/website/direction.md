# Referenzo Website â€” Frozen Direction

_Phase 1/2 gate: brand identity, content architecture and design direction frozen before implementation._
Status: **Landing page implemented in `apps/site` Â· other pages deferred**

## 1. Brand identity

- **Wordmark:** modular block mark + `REFERENZO` wordmark (Instrument Sans, 600, tight tracking). The mark is a small 5Ã—5 pixel grid forming an `R` with one Lilac accent block, used in header, footer, product previews and favicon.
- **Tagline:** Think in structure. Build with context.
- **Category line:** A visual workspace for ideas, projects, systems and AI.
- **Operating words:** STRUCTURE Â· CONTEXT Â· EXECUTION.
- **Voice:** Short, deliberate, confident, plain. Explain what something does before why it matters. No generic SaaS superlatives, no fake social proof, no invented capabilities.
- **Color:** Ink `#111315`, Paper `#F1EFE9`, Stone `#A7A79C`, Sage `#B6C5A5`, Lilac `#B9A8D8`. Paper is the editorial base; Ink is used for problem, product showcase, statement and footer sections; Sage closes the page.
- **Typography:** Instrument Serif (display, regular + italic accents) Â· Instrument Sans (body/UI) Â· Geist Mono (labels, metadata, diagram annotations). Fonts self-hosted via Fontsource.
- **Imagery ratio:** ~60% product/interface storytelling (code-drawn workspace previews), ~25% geometric art direction (connected-node diagrams), ~15% editorial typographic composition. No stock photography, no third-party logos.

## 2. Content architecture (landing)

| # | Section | Purpose / exact message |
| --- | --- | --- |
| 01 | Hero | â€œYour work is connected. Your tools should be too.â€ + 3D context graph, dual CTA, status indicator |
| 02 | Problem (Ink) | â€œYour project lives in too many places.â€ Documents Â· Diagrams Â· Conversations Â· Files; â€œthey don't share an understanding of your work.â€ |
| 03 | Philosophy (Paper) | â€œA project is more than a collection of files.â€ Large interconnected geometric composition |
| 04 | Meet the workspace | Four capabilities: 01 Visual structure Â· 02 Persistent context Â· 03 AI connectivity Â· 04 Controlled changes. Rows deep-link to showcase slides |
| 05 | Interactive showcase (Ink) | 4-slide carousel: Visual structure Â· Persistent context Â· MCP connectivity Â· Controlled writes (â€œStay in controlâ€) with code-drawn product previews; proposal slide lets the visitor approve/decline |
| 06 | One project, multiple tools (Paper) | Central context layer diagram: external AI clients read structured context via MCP; write operations can be subject to approval |
| 07 | Use cases (Paper) | Asymmetric bento: Software architecture (Ink) Â· Product design (Sage) Â· AI workflows (Lilac) |
| 08 | Statement (Ink) | â€œBuild with intention. Keep knowledge connected. Let tools work with context.â€ |
| 09 | Closing CTA (Sage) | â€œGive your work a place to connect.â€ + Get Referenzo / Read the documentation (honest release-status dialog) |
| 10 | Footer (Ink) | Wordmark, brand line, platform availability, 5 link columns, status, copyright |

**Navigation:** anchors only â€” Workspace, Showcase, MCP, Use cases + Get Referenzo. Unreleased destinations (docs, pricing, download, login, legal) are represented in the footer and open an honest release-status dialog instead of dead fake routes.

**Honesty rules:** No cloud sync, team collaboration, git integration, autonomous agents, fake pricing, invented SDK/API/CLI docs, or unverified download buttons. Product previews are labeled as interface previews. Public builds are marked â€œin developmentâ€.

## 3. Design direction

- **Contemporary Editorial Technology.** Type-led asymmetric grid, oversized serif headlines with italic accents, oversized numerals, hairline rules, generous whitespace, soft-corner cards, pill buttons/nav, restrained gradients, faint paper grain.
- **Distinct layout systems:** landing page (`apps/site`) is a standalone Vite app with its own tokens, independent of the authenticated product app (`apps/frontend`). Tokens are portable if a shared package is introduced later.
- **Motion:** Lenis smooth scroll (disabled for reduced motion) + GSAP ScrollTrigger reveals (`power4.out`, once, 0.75â€“1.1s), hero staggered word reveal without long intro, 3D hero graph with pointer tilt and drag rotation (pauses off-screen, static SVG fallback), subtle pacing. No scroll-jacking, no cursor followers, no constant background motion, no long intro delays.
- **Hero 3D:** React Three Fiber context graph â€” paper/lilac/sage/stone geometric nodes around a Paper project core, curved relation lines, travelling context packets in Sage/Lilac on selected or hovered connections, selectable nodes with contextual readout.
- **Performance/a11y:** semantic landmarks, skip link, visible focus rings, WCAG AA text contrast, `prefers-reduced-motion` fallbacks (static graph, no smooth scroll, instant reveals), lazy-loaded 3D chunk, canvas paused off-screen, touch-friendly controls.

