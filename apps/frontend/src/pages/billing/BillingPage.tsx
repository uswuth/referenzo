import { ArrowUpRight, Check, CreditCard, Minus, Sparkles } from "lucide-react";
import { useState } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
} from "@/components/expressive";

type BillingCycle = "monthly" | "annual";

const STARTER_FEATURES = [
  "Unlimited local Context Spaces",
  "Visual canvas & connected nodes",
  "Context Directives (Do, Don't, When, How, Ask, Refer)",
  "Connect external AI tools",
  "Approval-based context change workflow",
  "Community support on GitHub",
];

const PRO_FEATURES = [
  "Everything in Starter",
  "Encrypted sync across devices",
  "Version history for directives & notes",
  "Expanded media & reference library",
  "Multi-client activity overview",
  "Priority access to upcoming releases",
];

const CUSTOM_FEATURES = [
  "Everything in Pro",
  "Shared team Context Spaces",
  "Role-based review & approval rules",
  "Self-hosted workspace deployment option",
  "Guided onboarding & dedicated support",
];

const COMPARISON_MATRIX: Array<{
  label: string;
  starter: string | boolean;
  pro: string | boolean;
  custom: string | boolean;
}> = [
  { label: "Local Context Spaces", starter: "Unlimited", pro: "Unlimited", custom: "Unlimited" },
  { label: "Visual Graph & Directives", starter: true, pro: true, custom: true },
  { label: "External AI Tool Connections", starter: true, pro: true, custom: true },
  { label: "Encrypted Cross-Device Sync", starter: false, pro: true, custom: true },
  { label: "Directive Version History", starter: false, pro: true, custom: true },
  { label: "Shared Team Spaces & Roles", starter: false, pro: false, custom: true },
  { label: "Self-Hosted Option & SLA", starter: false, pro: false, custom: true },
];

export interface BillingPageProps {
  onOpenUsage?: () => void;
  onOpenActivity?: () => void;
  onOpenWorkspaces?: () => void;
}

function renderCell(val: string | boolean) {
  if (typeof val === "string") {
    return <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">{val}</span>;
  }
  return val ? (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
      <Check className="h-3.5 w-3.5" aria-label="Included" />
    </span>
  ) : (
    <Minus className="h-4 w-4 text-[var(--md-sys-color-on-surface-variant)]/45" aria-label="Not included" />
  );
}

export function BillingPage({ onOpenUsage }: BillingPageProps) {
  const [billing, setBilling] = useState<BillingCycle>("annual");
  const [seats, setSeats] = useState(15);

  const proPrice = billing === "annual" ? 12 : 15;
  const seatUnit = billing === "annual" ? (seats >= 25 ? 8 : 10) : seats >= 25 ? 10 : 12;
  const customTotal = seats * seatUnit;
  const customTier = seats >= 50 ? "Enterprise" : seats >= 25 ? "Product Org" : "Small Team";

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Expressive Header + Connected Billing Cycle Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <ExpressiveBadge tone="primary" className="gap-1">
            <CreditCard className="h-3 w-3" aria-hidden="true" />
            Plans
          </ExpressiveBadge>
          <h1 className="m3-type-display-small text-[var(--md-sys-color-on-surface)]">
            Simple plans. Full context.
          </h1>
          <p className="m3-type-body-medium max-w-2xl text-[var(--md-sys-color-on-surface-variant)]">
            Start free with the open-source desktop workspace. Upgrade only when you want
            encrypted sync, version history, or shared team spaces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Billing cycle"
            className="inline-flex items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={billing === "monthly"}
              onClick={() => setBilling("monthly")}
              className={`h-10 cursor-pointer px-4 text-xs font-bold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                billing === "monthly"
                  ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                  : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={billing === "annual"}
              onClick={() => setBilling("annual")}
              className={`h-10 cursor-pointer px-4 text-xs font-bold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                billing === "annual"
                  ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                  : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
              }`}
            >
              Annual
            </button>
          </div>
          {billing === "annual" ? <ExpressiveBadge tone="success">Save 20%</ExpressiveBadge> : null}
        </div>
      </div>

      {/* 3 Differentiated Expressive Plan Cards matching Landing Page PricingPage */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Starter */}
        <ExpressiveCard surface="low" radius="expressive" className="flex flex-col justify-between gap-6 p-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">Starter</h2>
              <ExpressiveBadge tone="neutral">Current</ExpressiveBadge>
            </div>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              For solo builders keeping project context structured locally.
            </p>
            <div className="flex items-baseline gap-1 pt-1">
              <span className="text-4xl font-extrabold tracking-tight tabular-nums text-[var(--md-sys-color-on-surface)]">
                $0
              </span>
              <span className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                / forever
              </span>
            </div>
            <ul className="space-y-2.5 pt-2">
              {STARTER_FEATURES.map((feat) => (
                <li
                  key={feat}
                  className="flex items-start gap-2.5 text-xs text-[var(--md-sys-color-on-surface)]"
                >
                  <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
          <ExpressiveButton type="button" variant="tonal" className="w-full" disabled>
            Included in Workspace
          </ExpressiveButton>
        </ExpressiveCard>

        {/* Pro (Highlighted) */}
        <ExpressiveCard
          surface="expressive"
          radius="expressive"
          className="flex flex-col justify-between gap-6 bg-[var(--md-sys-color-primary-container)] p-6 text-[var(--md-sys-color-on-primary-container)]"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m3-type-title-large flex items-center gap-1.5 text-[var(--md-sys-color-on-primary-container)]">
                <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
                Pro
              </h2>
              <ExpressiveBadge tone="primary">
                {billing === "annual" ? "Best Offer −20%" : "Popular"}
              </ExpressiveBadge>
            </div>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-primary-container)]/80">
              For daily AI-assisted workflows across devices and projects.
            </p>
            <div className="flex items-baseline gap-1 pt-1">
              <span className="text-4xl font-extrabold tracking-tight tabular-nums text-[var(--md-sys-color-on-primary-container)]">
                ${proPrice}
              </span>
              <span className="text-xs font-medium text-[var(--md-sys-color-on-primary-container)]/80">
                / mo{billing === "annual" ? " · billed yearly" : ""}
              </span>
            </div>
            <ul className="space-y-2.5 pt-2">
              {PRO_FEATURES.map((feat) => (
                <li
                  key={feat}
                  className="flex items-start gap-2.5 text-xs text-[var(--md-sys-color-on-primary-container)]"
                >
                  <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
          <ExpressiveButton type="button" variant="filled" className="w-full" disabled>
            Checkout Coming Soon
          </ExpressiveButton>
        </ExpressiveCard>

        {/* Custom (Interactive Seat Builder) */}
        <ExpressiveCard
          surface="expressive"
          radius="expressive"
          className="flex flex-col justify-between gap-6 bg-[var(--md-sys-color-tertiary-container)] p-6 text-[var(--md-sys-color-on-tertiary-container)]"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m3-type-title-large text-[var(--md-sys-color-on-tertiary-container)]">
                Custom
              </h2>
              <ExpressiveBadge tone="tertiary">{customTier}</ExpressiveBadge>
            </div>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-tertiary-container)]/80">
              Shared team spaces, governance rules, and optional self-hosting.
            </p>
            <div className="space-y-2 pt-1">
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-extrabold tracking-tight tabular-nums text-[var(--md-sys-color-on-tertiary-container)]">
                  ${customTotal}
                </span>
                <span className="text-xs font-medium text-[var(--md-sys-color-on-tertiary-container)]/80">
                  / mo · {seats} seats (${seatUnit}/seat)
                </span>
              </div>
              <input
                id="billing-team-seats"
                name="team_seats"
                type="range"
                min={5}
                max={100}
                step={5}
                value={seats}
                aria-label="Number of team seats"
                onChange={(e) => setSeats(Number(e.target.value))}
                className="w-full cursor-pointer accent-[var(--md-sys-color-tertiary)]"
              />
            </div>
            <ul className="space-y-2.5 pt-1">
              {CUSTOM_FEATURES.map((feat) => (
                <li
                  key={feat}
                  className="flex items-start gap-2.5 text-xs text-[var(--md-sys-color-on-tertiary-container)]"
                >
                  <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[var(--md-sys-color-tertiary)] text-[var(--md-sys-color-on-tertiary)]">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
          <ExpressiveButton type="button" variant="tonal" className="w-full" disabled>
            Contact Sales (Coming Soon)
          </ExpressiveButton>
        </ExpressiveCard>
      </div>

      {/* Borderless Comparison Matrix */}
      <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
              Compare plans
            </h2>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Direct parity with the plans listed on the Referenzo landing page.
            </p>
          </div>
          {onOpenUsage ? (
            <ExpressiveButton
              type="button"
              variant="tonal"
              size="sm"
              trailingIcon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onOpenUsage}
            >
              View MCP &amp; AI Usage
            </ExpressiveButton>
          ) : null}
        </div>
        <div className="space-y-1">
          <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(64px,1fr))] items-center gap-3 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            <span>Capability</span>
            <span className="text-center">Starter</span>
            <span className="text-center">Pro</span>
            <span className="text-center">Custom</span>
          </div>
          {COMPARISON_MATRIX.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(64px,1fr))] items-center gap-3 rounded-[18px] px-4 py-3 transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
            >
              <span className="text-xs font-medium text-[var(--md-sys-color-on-surface)]">
                {row.label}
              </span>
              <span className="flex justify-center">{renderCell(row.starter)}</span>
              <span className="flex justify-center">{renderCell(row.pro)}</span>
              <span className="flex justify-center">{renderCell(row.custom)}</span>
            </div>
          ))}
        </div>
      </ExpressiveCard>
    </div>
  );
}
