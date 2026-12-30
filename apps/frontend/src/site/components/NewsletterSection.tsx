import { ArrowRight, Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { M3Shape } from "../shared/m3/M3Shapes";
import "./newsletter-section.css";

export function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }
    setError("");
    setSubmitted(true);
  };

  return (
    <section className="rfz-nl rfz-sr-reveal" aria-labelledby="rfz-nl-heading">
      <div className="rfz-nl-bento">
        <div className="rfz-nl-bento__main">
          <h2 id="rfz-nl-heading" className="rfz-nl-title">
            Updates worth opening.
          </h2>
          <p className="rfz-nl-sub">
            Major product updates and early desktop builds — nothing else.
          </p>

          <div className="rfz-nl-form-wrap">
            {submitted ? (
              <div className="rfz-nl-success" role="status" aria-live="polite">
                <span className="rfz-nl-success__icon" aria-hidden="true">
                  <Check size={18} />
                </span>
                <div>
                  <strong>You’re on the list.</strong>
                  <span>We’ll keep it short and worth reading.</span>
                </div>
              </div>
            ) : (
              <form
                className="rfz-nl-form rfz-nl-form--stacked"
                onSubmit={handleSubmit}
                noValidate
              >
                <label htmlFor="rfz-nl-email" className="rfz-nl-sr-only">
                  Email address
                </label>
                <input
                  id="rfz-nl-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError("");
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "rfz-nl-error" : undefined}
                  className="rfz-nl-input"
                />
                <button type="submit" className="rfz-nl-btn">
                  <span>Join updates</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </form>
            )}

            {error ? (
              <p id="rfz-nl-error" className="rfz-nl-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </div>

        <aside className="rfz-nl-bento__side">
          <M3Shape shape="flower" morphStyle={false} className="rfz-nl-bento__flower" />
          <ul className="rfz-nl-perks">
            <li>
              <Check size={16} aria-hidden="true" />
              <span>Zero spam</span>
            </li>
            <li>
              <Check size={16} aria-hidden="true" />
              <span>Major releases only</span>
            </li>
            <li>
              <Check size={16} aria-hidden="true" />
              <span>Unsubscribe anytime</span>
            </li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
