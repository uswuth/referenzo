import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, Check, Minus } from "lucide-react";
import { useRef, useState } from "react";
import {
  ConnectedButtonGroup,
  MagneticPillButton,
  RollingOdometer,
  ThickExpressiveSlider,
} from "../shared/m3/M3Primitives";
import { M3Shape } from "../shared/m3/M3Shapes";
import { REFERENZO_GITHUB_URL } from "../data/productContent";
import type { SiteSubPage } from "./pageTypes";
import "./pricing-page.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type BillingCycle = "monthly" | "annual";

interface PricingPageProps {
  onGoPage: (page: SiteSubPage) => void;
}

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

function renderCell(val: string | boolean) {
  if (typeof val === "string") return val;
  return val ? <Check size={16} aria-label="Included" /> : <Minus size={16} opacity={0.45} aria-label="Not included" />;
}

export function PricingPage({ onGoPage }: PricingPageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const [billing, setBilling] = useState<BillingCycle>("annual");
  const [seats, setSeats] = useState(15);

  const proPrice = billing === "annual" ? 12 : 15;
  const seatUnit = billing === "annual" ? (seats >= 25 ? 8 : 10) : seats >= 25 ? 10 : 12;
  const customTotal = seats * seatUnit;
  const customTier = seats >= 50 ? "Enterprise" : seats >= 25 ? "Product Org" : "Small Team";

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".rfz-pricing-hero > *",
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.7,
            stagger: 0.08,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );

        ScrollTrigger.batch(".rfz-plan-card", {
          start: "top 90%",
          once: true,
          onEnter: (batch) =>
            gsap.fromTo(
              batch,
              { y: 36, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.65,
                stagger: 0.09,
                ease: "power3.out",
                clearProps: "transform,opacity",
                overwrite: true,
              },
            ),
        });
      });
      return () => mm.revert();
    },
    { scope: pageRef },
  );

  return (
    <main ref={pageRef} className="rfz-pricing" aria-label="Referenzo pricing">
      {/* Brutal M3 Expressive Header */}
      <header className="rfz-pricing-hero">
        <M3Shape shape="clover" morphStyle={false} className="rfz-pricing-hero__blob" />
        <h1 className="rfz-pricing-hero__title">
          Simple plans.
          <br />
          Full context.
        </h1>

        <div className="rfz-pricing-hero__row">
          <p className="rfz-pricing-hero__lede">
            Start free with the open-source desktop workspace. Upgrade only when you
            want encrypted sync, version history, or shared team spaces.
          </p>

          <div className="rfz-pricing-toggle-wrap">
            <ConnectedButtonGroup<BillingCycle>
              ariaLabel="Billing cycle"
              value={billing}
              onChange={setBilling}
              options={[
                { value: "monthly", label: "Monthly" },
                { value: "annual", label: "Annual" },
              ]}
            />
            {billing === "annual" ? (
              <span className="rfz-pricing-save-tag">Save 20%</span>
            ) : null}
          </div>
        </div>
      </header>

      {/* 3 Differentiated Cards: 2 Preset + 1 Interactive Custom Builder */}
      <section className="rfz-pricing-grid" aria-label="Pricing plans">
        {/* Plan 1: Starter (Preset) */}
        <article className="rfz-plan-card rfz-plan-card--starter">
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div className="rfz-plan-card__head">
              <h2 className="rfz-plan-card__name">Starter</h2>
              <p className="rfz-plan-card__desc">
                For solo builders keeping project context structured locally.
              </p>
            </div>

            <div className="rfz-plan-price">
              <span className="rfz-plan-price__sym">$</span>
              <RollingOdometer value={0} className="rfz-plan-price__num" />
              <span className="rfz-plan-price__unit">/ forever</span>
            </div>

            <ul className="rfz-plan-features">
              {STARTER_FEATURES.map((feat) => (
                <li key={feat}>
                  <span className="rfz-plan-check" aria-hidden="true">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <MagneticPillButton
            variant="tonal"
            className="rfz-plan-cta"
            onClick={() => onGoPage("download")}
          >
            <span>Download Free</span>
            <ArrowRight size={15} />
          </MagneticPillButton>
        </article>

        {/* Plan 2: Pro (Recommended Preset + Offer Bookmark Ribbon) */}
        <article className="rfz-plan-card rfz-plan-card--pro">
          <div className="rfz-offer-bookmark" aria-label="Best offer">
            <span className="rfz-offer-bookmark__label">
              {billing === "annual" ? "Best Offer" : "Popular"}
            </span>
            <span className="rfz-offer-bookmark__value">
              {billing === "annual" ? "−20%" : "PRO"}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", position: "relative", zIndex: 2 }}>
            <div className="rfz-plan-card__head" style={{ paddingRight: "5.25rem" }}>
              <h2 className="rfz-plan-card__name">Pro</h2>
              <p className="rfz-plan-card__desc">
                For daily AI-assisted workflows across devices and projects.
              </p>
            </div>

            <div className="rfz-plan-price">
              <span className="rfz-plan-price__sym">$</span>
              <RollingOdometer value={proPrice} className="rfz-plan-price__num" />
              <span className="rfz-plan-price__unit">
                / mo{billing === "annual" ? " · billed yearly" : ""}
              </span>
            </div>

            <ul className="rfz-plan-features">
              {PRO_FEATURES.map((feat) => (
                <li key={feat}>
                  <span className="rfz-plan-check" aria-hidden="true">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <MagneticPillButton
            variant="primary"
            className="rfz-plan-cta"
            style={{ position: "relative", zIndex: 2 }}
            onClick={() => onGoPage("download")}
          >
            <span>Start Early Access</span>
            <ArrowRight size={15} />
          </MagneticPillButton>

          <M3Shape shape="sunburst" morphStyle={false} className="rfz-plan-card__deco" />
        </article>

        {/* Plan 3: Custom (Interactive Seat Builder) */}
        <article className="rfz-plan-card rfz-plan-card--custom">
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div className="rfz-plan-card__head">
              <h2 className="rfz-plan-card__name">Custom</h2>
              <p className="rfz-plan-card__desc">
                Build a shared context layer tailored to your team size.
              </p>
            </div>

            <div className="rfz-plan-price">
              <span className="rfz-plan-price__sym">$</span>
              <RollingOdometer value={customTotal} className="rfz-plan-price__num" />
              <span className="rfz-plan-price__unit">
                / mo · {seats} seats
              </span>
            </div>

            <div className="rfz-custom-dial">
              <div className="rfz-custom-dial__row">
                <span>Team seats: {seats}</span>
                <span className="rfz-custom-dial__tier">{customTier}</span>
              </div>
              <ThickExpressiveSlider
                min={5}
                max={100}
                step={5}
                detents={5}
                value={seats}
                onChange={setSeats}
                ariaLabel="Select number of team seats"
              />
              <span style={{ fontSize: "0.78rem", opacity: 0.78 }}>
                ${seatUnit} / seat · {seats >= 25 ? "volume discount applied" : "volume discount starts at 25 seats"}
              </span>
            </div>

            <ul className="rfz-plan-features">
              {CUSTOM_FEATURES.map((feat) => (
                <li key={feat}>
                  <span className="rfz-plan-check" aria-hidden="true">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <a
            href={REFERENZO_GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            style={{ textDecoration: "none" }}
          >
            <MagneticPillButton variant="primary" className="rfz-plan-cta">
              <span>Talk on GitHub</span>
              <ArrowRight size={15} />
            </MagneticPillButton>
          </a>
        </article>
      </section>

      {/* Clean Comparison Matrix */}
      <section className="rfz-compare-wrap" aria-label="Compare plans">
        <h2 className="rfz-compare-title">Compare at a glance.</h2>
        <div className="rfz-compare-board">
          <table className="rfz-compare-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Starter</th>
                <th>Pro</th>
                <th>Custom</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON_MATRIX.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{renderCell(row.starter)}</td>
                  <td>{renderCell(row.pro)}</td>
                  <td>{renderCell(row.custom)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="rfz-pricing-note">
        <strong>Early-access note:</strong> Referenzo&apos;s local workspace is open source on GitHub.
        Pro and Custom reflect planned hosted sync and team tiers; no payment is required during early access.
      </p>
    </main>
  );
}
