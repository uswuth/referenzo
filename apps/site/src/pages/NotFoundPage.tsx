import { ArrowRight } from "@/components/Icons";
import { Link } from "@/lib/router";
import { GridBackdrop } from "@/components/GridBackdrop";

export function NotFoundPage() {
  return (
    <div className="page page--notfound section--paper">
      <GridBackdrop className="page-hero__backdrop" label="404 / not found" />
      <div className="container notfound">
        <p className="mono-label" data-reveal="fade">404 / R / 001</p>
        <h1 className="display-xl notfound__title" data-hero>
          <span className="line-mask"><span className="line">This page</span></span>
          <span className="line-mask"><span className="line">is not in the</span></span>
          <span className="line-mask"><span className="line"><em>structure.</em></span></span>
        </h1>
        <p className="lead notfound__lead" data-reveal="up">The route you requested doesnâ€™t exist. Use the main pages below.</p>
        <div className="notfound__actions" data-reveal="up">
          <Link to="/" className="btn btn--ink">Go home <span className="btn__icon btn__icon--right"><ArrowRight width={16} height={16} /></span></Link>
          <Link to="/docs" className="text-link">Documentation <ArrowRight width={16} height={16} /></Link>
        </div>
      </div>
    </div>
  );
}


