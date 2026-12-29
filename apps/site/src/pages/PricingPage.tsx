import { ArrowRight, ArrowUpRight } from "@/components/Icons";
import { Link } from "@/lib/router";
import { GridBackdrop } from "@/components/GridBackdrop";
import { PRICING_FAQ, PRICING_PLANS, PRICING_ROWS } from "@/content/pricing";

function statusClass(status: string) {
  return `pricing-status pricing-status--${status}`;
}

export function PricingPage() {
  return (
    <div className="page page--pricing">
      <section className="page-hero section--paper" aria-labelledby="pricing-title">
        <GridBackdrop className="page-hero__backdrop" label="Pricing / unpublished" />
        <div className="container page-hero__inner">
          <div className="meta-row">
            <span className="meta-row__left"><span className="meta-row__index">PR / 001</span><span aria-hidden="true">â€”</span><span>Pricing</span></span>
            <span>Honest terms Â· no placeholder checkout</span>
          </div>
          <div className="page-hero__grid">
            <div>
              <p className="mono-label page-hero__eyebrow" data-reveal="fade">Commercial status</p>
              <h1 id="pricing-title" className="display-xl page-hero__title" data-hero>
                <span className="line-mask"><span className="line">Pricing will be</span></span>
                <span className="line-mask"><span className="line">published when</span></span>
                <span className="line-mask"><span className="line"><em>itâ€™s real.</em></span></span>
              </h1>
            </div>
            <div className="page-hero__aside" data-reveal="up">
              <p className="lead">Referenzo is in active development. Plans, entitlements, limits, and sync/AI terms are not finalized, so this page shows structure without inventing numbers.</p>
              <div className="page-hero__actions">
                <Link to="/download" className="btn btn--ink">Download status <span className="btn__icon btn__icon--up"><ArrowUpRight width={16} height={16} /></span></Link>
                <Link to="/product" className="text-link">See the product <ArrowRight width={16} height={16} /></Link>
              </div>
            </div>
          </div>

          <div className="pricing-plans" data-reveal-group>
            {PRICING_PLANS.map((plan) => (
              <article key={plan.id} className="pricing-plan" data-reveal="up">
                <div className="pricing-plan__top">
                  <p className="mono-label">{plan.who}</p>
                  <span className="pricing-plan__badge">Unpublished</span>
                </div>
                <h2 className="pricing-plan__name">{plan.name}</h2>
                <p className="pricing-plan__price">{plan.priceLabel}</p>
                <p className="pricing-plan__desc">{plan.description}</p>
                <ul className="pricing-plan__list">
                  {plan.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
                <Link to={plan.cta.to} className="text-link">{plan.cta.label} <ArrowUpRight width={15} height={15} /></Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--paper pricing-compare" aria-labelledby="compare-title">
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">01</span><span aria-hidden="true">/</span><span>Comparison</span></span><span>What is / isnâ€™t decided</span></div>
          <div className="section-head">
            <h2 id="compare-title" className="display-lg" data-reveal="up">A clear view, <em>without fake certainty.</em></h2>
          </div>
          <div className="pricing-table-wrap" data-reveal="up">
            <table className="pricing-table">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Local Preview</th>
                  <th>Team</th>
                  <th>Organization</th>
                </tr>
              </thead>
              <tbody>
                {PRICING_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td>
                      <span className="pricing-feature">{row.feature}</span>
                      <span className="pricing-feature-note">{row.note}</span>
                    </td>
                    {(["local", "team", "organization"] as const).map((k) => (
                      <td key={k}><span className={statusClass(row.values[k].status)}>{row.values[k].label}</span></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section section--ink pricing-notes" aria-labelledby="notes-title">
        <div className="container pricing-notes__grid">
          <div data-reveal="up">
            <p className="mono-label">02 / Terms in plain language</p>
            <h2 id="notes-title" className="display-lg">Local use now. <em>Commercial terms later.</em></h2>
          </div>
          <div className="pricing-notes__cards" data-reveal-group>
            <article className="pricing-note" data-reveal="up">
              <span className="mono-label">Desktop / local</span>
              <p>Referenzo is being built as a desktop-first workspace. Public installers are not available yet.</p>
            </article>
            <article className="pricing-note" data-reveal="up">
              <span className="mono-label">Storage / sync</span>
              <p>No cloud sync, seat model, or storage quota is published. Any future sync terms will be stated explicitly.</p>
            </article>
            <article className="pricing-note" data-reveal="up">
              <span className="mono-label">AI / MCP</span>
              <p>MCP connectivity exists in backend development; AI usage limits or paid AI entitlements are not announced.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section section--paper pricing-faq" aria-labelledby="faq-title">
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">03</span><span aria-hidden="true">/</span><span>FAQ</span></span><span>Short, honest answers</span></div>
          <div className="pricing-faq__grid">
            <h2 id="faq-title" className="display-lg" data-reveal="up">Questions, <em>answered plainly.</em></h2>
            <div className="pricing-faq__list">
              {PRICING_FAQ.map((item) => (
                <details key={item.q} className="pricing-faq__item" data-reveal="up">
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}


