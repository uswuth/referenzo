# Referenzo Website — Editorial Multi-page v2 (Supplemental)

_This document extends the frozen landing baseline in `direction.md`. It does not rewrite frozen product decisions; it records the multi-page/public-site implementation plan required by the 2026 editorial upgrade brief._

## Amendment note (applies to `direction.md`)

The landing-page baseline remains valid for brand, voice, palette, typography, hero graph behavior, and the homepage story sequence. This v2 supplement adds:

- Real primary routes (`/`, `/product`, `/docs/*`, `/pricing`, `/download`, `/login`, `404`) instead of anchor-primary navigation.
- Shared public-site shell (header, mobile nav, footer, page transitions, metadata).
- Product, Documentation, Pricing, Download, Login as first-class pages.
- Editorial brutalism + Swiss-grid visual system and reusable motion primitives.
- Honest status handling: unreleased commercial/build/auth capabilities remain explicit; docs only describe implemented or clearly labeled planned/design-contract behavior.

## Route map

| Route | Purpose | Status |
| --- | --- | --- |
| `/` | Homepage (existing 10-section story, upgraded composition/motion) | Public |
| `/product` | Product-led explanation and interface compositions | Public |
| `/docs` | Documentation index / Getting Started landing | Public |
| `/docs/:slug` | Documentation page (real content, deep-linkable) | Public |
| `/pricing` | Honest pricing/plans presentation (unpublished commercial terms) | Public |
| `/download` | Desktop distribution page (no fake builds) | Public |
| `/login` | Brand-led auth layout; no fabricated success | Public (UI only) |
| `*` | Designed 404 | Public |

Primary navigation: Product, Documentation, Pricing, Download, Login, Get Referenzo (CTA to `/download`).
No primary nav item may resolve to a homepage anchor or status dialog.

## Content/status model (docs)

Status labels used in docs UI/content:
- **Implemented** — verified in current backend/source contracts.
- **Preview** — implemented backend capability not yet packaged as a public end-user flow.
- **Design contract** — architecture/spec exists; not implemented runtime behavior.
- **Not available** — no verified implementation/release.

Verified implemented (docs may describe concretely):
- Auth/session/profile/geography/workspace REST modules.
- MCP Streamable HTTP endpoint at `/mcp` (separate from `/api/v1` REST).
- MCP auth via `Authorization: Bearer rfz_mcp_*` or `X-MCP-Token`.
- Active MCP tool: `referenzo_whoami` (requires `context:read`) returning agent/workspace/owner identity, scopes, session/transport, optional client/protocol metadata.
- MCP scopes: `context:read`, `context:write`, `nodes:inspect`, `nodes:write`, `search:query`, `assets:read`, `mcp:invoke`.
- Context Spaces (workspace-scoped) with 1:1 Context Graph.
- Context Nodes: types `requirement`, `documentation`, `design`, `rule`, `reference`, `feature`; materialized UUID path; max depth 32; name/slug/description/metadata/position/size/sort; archive/restore/move/children/descendants/ancestors.
- MCP Observatory/activity endpoints.

Design contract / planned (must be labeled, never presented as shipped):
- Relationships model, retrieval/inheritance/relevance/verification engine.
- Directives, Assets, proposals, provenance/verification lifecycle.
- Additional MCP tools beyond `referenzo_whoami`.
- SDKs, CLI, cloud sync, team collaboration, autonomous agents.

## Pricing config (centralized)

Pricing is **unpublished**. The page must render from a central config (`src/content/pricing.ts`) containing:
- plan ids/names/status (`planned`/`unpublished`)
- price display (`Unpublished` / `To be announced`) — no numeric prices
- feature rows with explicit availability (`available`, `planned`, `not-included`, `unpublished`)
- FAQ entries and legal/commercial notes
- CTA targets to real routes (`/download`, `/docs`, `/product`)

No fabricated limits, seats, storage quotas, sync entitlements, AI credits, or checkout flow.

## Download/release config (centralized)

`src/content/release.ts` (or equivalent) contains:
- current public release status (`no-public-build`)
- platforms (Windows/macOS/Linux) with status (`planned`, `available`)
- install/verification fields nullable when unavailable
- release notes only for verified releases; otherwise explicit “No public release notes yet”.

No fake download URLs/buttons.

## Auth boundary

Public `/login` is a UI surface only:
- email/password fields, client-side validation, disabled/loading/error presentation
- submit produces honest “Public sign-in is not available in this preview build.” (or equivalent) unless a real supported endpoint is wired in site config
- no token storage, no fake session, no OAuth buttons for unsupported providers
- password recovery/registration links shown only if real routes/support exist; otherwise explicit unavailable status

## Shared primitives (planned)

- `Router` / `Link` / `useRoute` (History API, no dependency)
- `SiteShell` (skip link, header, route outlet, footer, transition)
- `PageIntro` / `SectionHead` / `EditorialMeta`
- `GridBackdrop` / `AsciiPanel`
- `GalleryFrame` / `MockBrowserFrame` reuse
- `usePageMotion` (scoped GSAP context, reduced-motion aware)
- `StatusNotice` (honest unavailable states)

## Motion system

- One persistent Lenis instance owned by shell.
- Per-route GSAP context created on route/content mount and reverted on cleanup.
- Existing data-attribute reveal selectors preserved where practical.
- Route transition: short opacity/clip overlay, disabled for reduced motion.
- No duplicate ScrollTriggers after navigation; refresh after fonts/images when needed.

## QA checklist

- Direct load/back/forward for every route and 404.
- Header/footer/mobile nav links all real.
- Homepage carousel, capability links, connect hover/tap, proposal approve/decline.
- Keyboard nav/focus visible/dialog or menu focus handling.
- Reduced motion: no hidden content, no forced smooth scroll.
- Missing WebGL: hero static fallback.
- Widths: 360/390/768/1024/1280/1600, no horizontal overflow.
- Console clean except accepted upstream Three/R3F Clock deprecation warning if present.
- `pnpm --dir apps/site exec tsc -b` and `pnpm --dir apps/site run build` pass.
