import { ArrowUpRight } from "lucide-react";
import { M3Shape, type M3ShapeKind } from "../shared/m3/M3Shapes";
import type { SiteSubPage } from "../pages/pageTypes";
import "./problems-section.css";

interface ProblemCardSpec {
  id: string;
  title: string;
  line: string;
  shape: M3ShapeKind;
  tone: "primary-soft" | "surface" | "tertiary-soft" | "secondary-soft";
}

const PROBLEMS_BENTO: ProblemCardSpec[] = [
  {
    id: "fragmented",
    title: "Fragmented knowledge",
    line: "Specs, rules, and links scattered across tools.",
    shape: "clover",
    tone: "primary-soft",
  },
  {
    id: "context-loss",
    title: "Repeated context loss",
    line: "Every new AI session starts from zero.",
    shape: "arch",
    tone: "surface",
  },
  {
    id: "relationships",
    title: "Hidden relationships",
    line: "Folders hide how decisions connect.",
    shape: "cookie",
    tone: "tertiary-soft",
  },
  {
    id: "drift",
    title: "Drift across tools",
    line: "Different assistants follow stale rules.",
    shape: "flower",
    tone: "surface",
  },
  {
    id: "unchecked-writes",
    title: "Unchecked AI writes",
    line: "AI edits need your sign-off first.",
    shape: "sunburst",
    tone: "secondary-soft",
  },
];

interface ProblemsSectionProps {
  onGoPage: (page: SiteSubPage) => void;
}

export function ProblemsSection({ onGoPage }: ProblemsSectionProps) {
  return (
    <section className="rfz-pb" aria-labelledby="rfz-pb-heading">
      <div className="rfz-pb__head rfz-sr-reveal">
        <h2 id="rfz-pb-heading" className="rfz-pb__title">
          Five reasons project
          <br />
          context breaks.
        </h2>
      </div>

      <div className="rfz-pb__grid">
        {PROBLEMS_BENTO.map((item) => (
          <article
            key={item.id}
            className="rfz-pb-card rfz-sr-card"
            data-tone={item.tone}
          >
            <M3Shape
              shape={item.shape}
              morphStyle={false}
              className="rfz-pb-card__shape"
            />
            <div className="rfz-pb-card__copy">
              <h3 className="rfz-pb-card__title">{item.title}</h3>
              <p className="rfz-pb-card__line">{item.line}</p>
            </div>
          </article>
        ))}

        {/* 6th resolution tile balances the grid and closes the story arc */}
        <button
          type="button"
          className="rfz-pb-card rfz-pb-card--cta rfz-sr-card"
          data-tone="primary"
          onClick={() => onGoPage("features")}
        >
          <M3Shape
            shape="clover"
            morphStyle={false}
            className="rfz-pb-card__shape"
          />
          <span className="rfz-pb-card__icon" aria-hidden="true">
            <ArrowUpRight size={20} />
          </span>
          <div className="rfz-pb-card__copy">
            <h3 className="rfz-pb-card__title">One fix.</h3>
            <p className="rfz-pb-card__line">
              Explore structured context features.
            </p>
          </div>
        </button>
      </div>
    </section>
  );
}
