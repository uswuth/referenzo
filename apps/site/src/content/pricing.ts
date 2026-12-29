export type PlanAvailability = "available" | "planned" | "not-included" | "unpublished";

export type PricingPlan = {
  id: string;
  name: string;
  status: "unpublished";
  priceLabel: string;
  description: string;
  who: string;
  items: string[];
  cta: { label: string; to: string };
};

export type PricingRow = {
  feature: string;
  note: string;
  values: Record<string, { label: string; status: PlanAvailability }>;
};

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "local",
    name: "Local Preview",
    status: "unpublished",
    priceLabel: "Unpublished",
    description: "For individuals exploring the Referenzo workspace model on their own machine.",
    who: "Individual builders / local-first use",
    items: [
      "Local workspace and context structure",
      "Visual graph and node organization",
      "MCP connection model (when available in release)",
      "No public build yet",
    ],
    cta: { label: "See download status", to: "/download" },
  },
  {
    id: "team",
    name: "Team",
    status: "unpublished",
    priceLabel: "To be announced",
    description: "For teams that need shared structure and controlled collaboration around project context.",
    who: "Teams / shared projects",
    items: [
      "Everything in Local Preview",
      "Collaboration and sync terms unpublished",
      "Entitlements and limits unpublished",
      "No checkout or signup flow",
    ],
    cta: { label: "Read product direction", to: "/product" },
  },
  {
    id: "organization",
    name: "Organization",
    status: "unpublished",
    priceLabel: "To be announced",
    description: "For organizations with governance, deployment, and support requirements.",
    who: "Organizations / governance",
    items: [
      "Everything in Team",
      "Security/governance packaging unpublished",
      "Deployment/support terms unpublished",
      "Contact channels not published yet",
    ],
    cta: { label: "Read documentation", to: "/docs" },
  },
];

export const PRICING_ROWS: PricingRow[] = [
  {
    feature: "Desktop workspace",
    note: "Local visual environment for projects and context.",
    values: {
      local: { label: "Planned", status: "planned" },
      team: { label: "Planned", status: "planned" },
      organization: { label: "Planned", status: "planned" },
    },
  },
  {
    feature: "Context graph & nodes",
    note: "Structured nodes and graph organization (backend contracts exist; product packaging in progress).",
    values: {
      local: { label: "In development", status: "planned" },
      team: { label: "In development", status: "planned" },
      organization: { label: "In development", status: "planned" },
    },
  },
  {
    feature: "MCP connectivity",
    note: "Authenticated MCP endpoint exists; tool surface currently limited.",
    values: {
      local: { label: "Preview (limited)", status: "planned" },
      team: { label: "Unpublished", status: "unpublished" },
      organization: { label: "Unpublished", status: "unpublished" },
    },
  },
  {
    feature: "Cloud sync / shared collaboration",
    note: "Not announced as a shipped capability.",
    values: {
      local: { label: "Not available", status: "not-included" },
      team: { label: "Unpublished", status: "unpublished" },
      organization: { label: "Unpublished", status: "unpublished" },
    },
  },
  {
    feature: "Commercial pricing",
    note: "No public prices, limits, or entitlements are published.",
    values: {
      local: { label: "Unpublished", status: "unpublished" },
      team: { label: "Unpublished", status: "unpublished" },
      organization: { label: "Unpublished", status: "unpublished" },
    },
  },
];

export const PRICING_FAQ = [
  {
    q: "Is there a public price today?",
    a: "No. Referenzo pricing and entitlements are not finalized, so this page does not publish placeholder prices or limits.",
  },
  {
    q: "Can I download Referenzo now?",
    a: "Not yet. Public desktop builds are not available. The Download page shows the current release status and supported target platforms.",
  },
  {
    q: "Is MCP available?",
    a: "An authenticated MCP Streamable HTTP endpoint exists in the backend with a limited tool surface (`referenzo_whoami`). Broader MCP tools and packaged product flows are still in development.",
  },
  {
    q: "Does Referenzo offer cloud sync or team collaboration?",
    a: "Those capabilities are not announced as shipped. Any future sync/collaboration terms will be published only when real product behavior exists.",
  },
];
