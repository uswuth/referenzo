import { useState, type FormEvent } from "react";
import { Link } from "@/lib/router";
import { GridBackdrop } from "@/components/GridBackdrop";
import { Wordmark } from "@/components/Wordmark";

type Errors = { email?: string; password?: string; form?: string };

function validate(email: string, password: string): Errors {
  const errors: Errors = {};
  if (!email.trim()) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
  if (!password) errors.password = "Password is required.";
  else if (password.length < 8) errors.password = "Password must be at least 8 characters.";
  return errors;
}

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "unavailable">("idle");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus("idle");
    const next = validate(email, password);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    // No fabricated auth. Public sign-in is not wired in this preview.
    window.setTimeout(() => {
      setLoading(false);
      setStatus("unavailable");
      setErrors({ form: "Public sign-in is not available in this preview build. Accounts open with the public release." });
    }, 650);
  };

  return (
    <div className="page page--login section--paper">
      <GridBackdrop className="page-hero__backdrop" label="Account / sign in" />
      <div className="container login-layout">
        <div className="login-brand" data-reveal="up">
          <p className="mono-label">Account / R / 001</p>
          <Wordmark className="wordmark--lg login-brand__mark" markSize={44} />
          <h1 className="login-brand__title display-lg">A quieter place to <em>enter the workspace.</em></h1>
          <p className="lead login-brand__lead">Referenzo accounts will connect the desktop workspace and public services when the release is ready. This preview does not authenticate real users.</p>
          <div className="login-brand__notes">
            <p><span className="status-dot status-dot--dark" aria-hidden="true" /> Public accounts not open yet</p>
            <p><span className="mono-label">No OAuth providers advertised</span></p>
          </div>
        </div>

        <div className="login-panel" data-reveal="up">
          <div className="login-panel__head">
            <p className="mono-label">Sign in</p>
            <h2 className="login-panel__title">Welcome back</h2>
            <p className="login-panel__sub">Use your Referenzo account when public access opens.</p>
          </div>

          <form className="login-form" onSubmit={onSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="login-email">Email</label>
              <input
                id="login-email"
                className={`field__input${errors.email ? " is-error" : ""}`}
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "login-email-error" : undefined}
                placeholder="name@example.com"
              />
              {errors.email ? <p id="login-email-error" className="field__error" role="status">{errors.email}</p> : null}
            </div>

            <div className="field">
              <div className="field__row">
                <label className="field__label" htmlFor="login-password">Password</label>
                <span className="field__hint">Recovery available at public release</span>
              </div>
              <input
                id="login-password"
                className={`field__input${errors.password ? " is-error" : ""}`}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "login-password-error" : undefined}
                placeholder="Enter your password"
              />
              {errors.password ? <p id="login-password-error" className="field__error" role="status">{errors.password}</p> : null}
            </div>

            {errors.form ? <div className="login-form__status" role="alert">{errors.form}</div> : null}
            {status === "unavailable" && !errors.form ? <div className="login-form__status" role="status">Public sign-in is not available yet.</div> : null}

            <button type="submit" className="btn btn--ink login-form__submit" disabled={loading}>
              {loading ? "Checking..." : "Sign in"}
            </button>
          </form>

          <div className="login-panel__foot">
            <p className="login-panel__foot-text">Need an account? <span className="login-panel__muted">Registration opens with the public release.</span></p>
            <p className="login-panel__foot-text"><Link to="/download" className="text-link">Download status <span aria-hidden="true">→</span></Link></p>
          </div>
        </div>
      </div>
    </div>
  );
}
