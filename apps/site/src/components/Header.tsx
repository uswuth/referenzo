import { useEffect, useState } from "react";
import { getLenis } from "@/lib/motion";
import { Link, useRoute } from "@/lib/router";
import { ArrowUpRight, CloseIcon, MenuIcon } from "./Icons";
import { Wordmark } from "./Wordmark";

const NAV_ITEMS = [
  {
    label: "Product",
    to: "/product",
    note: "Workspace, structure, MCP, control.",
  },
  {
    label: "Documentation",
    to: "/docs",
    note: "Guides, concepts, and verified reference.",
  },
  {
    label: "Pricing",
    to: "/pricing",
    note: "Unpublished plans, honest terms.",
  },
  {
    label: "Download",
    to: "/download",
    note: "Desktop builds and release status.",
  },
] as const;

export function Header() {
  const route = useRoute();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add("menu-open");
    getLenis()?.stop();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      root.classList.remove("menu-open");
      getLenis()?.start();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Close menu on route change.
  useEffect(() => {
    setOpen(false);
  }, [route.pathname]);

  const isActive = (to: string) => {
    if (to === "/") return route.pathname === "/";
    return route.pathname === to || route.pathname.startsWith(`${to}/`);
  };

  return (
    <>
      <header className={`site-header${scrolled || open ? " is-scrolled" : ""}${open ? " is-menu-open" : ""}`}>
        <div className="container site-header__inner">
          <Link to="/" className="site-header__brand" aria-label="Referenzo — home">
            <Wordmark markSize={26} />
          </Link>

          <nav className="site-nav" aria-label="Primary">
            <ul className="site-nav__list">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className={`site-nav__link${isActive(item.to) ? " is-active" : ""}`}
                    aria-current={isActive(item.to) ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="site-header__actions">
            <Link to="/login" className="site-header__login">
              Sign in
            </Link>
            <Link to="/download" className="btn btn--ink btn--sm site-header__cta">
              Get Referenzo
              <span className="btn__icon btn__icon--up">
                <ArrowUpRight width={15} height={15} />
              </span>
            </Link>
            <button
              type="button"
              className="menu-toggle"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </div>
      </header>

      {open ? (
        <div id="mobile-menu" className="mobile-menu">
          <div className="container mobile-menu__inner">
            <p className="mono-label mobile-menu__eyebrow">Menu · R / 001</p>
            <nav aria-label="Mobile">
              <ol className="mobile-menu__list">
                {NAV_ITEMS.map((item, index) => (
                  <li key={item.to}>
                    <Link to={item.to} className="mobile-menu__link" onClick={() => setOpen(false)}>
                      <span className="mono-label mobile-menu__index">0{index + 1}</span>
                      <span className="mobile-menu__label-wrap">
                        <span className="mobile-menu__label">{item.label}</span>
                        <span className="mobile-menu__note">{item.note}</span>
                      </span>
                      <ArrowUpRight width={22} height={22} />
                    </Link>
                  </li>
                ))}
                <li>
                  <Link to="/login" className="mobile-menu__link" onClick={() => setOpen(false)}>
                    <span className="mono-label mobile-menu__index">05</span>
                    <span className="mobile-menu__label-wrap">
                      <span className="mobile-menu__label">Sign in</span>
                      <span className="mobile-menu__note">Account access for the public release.</span>
                    </span>
                    <ArrowUpRight width={22} height={22} />
                  </Link>
                </li>
              </ol>
            </nav>
            <div className="mobile-menu__foot">
              <Link to="/download" className="btn btn--ink" onClick={() => setOpen(false)}>
                Get Referenzo
                <span className="btn__icon btn__icon--up">
                  <ArrowUpRight width={16} height={16} />
                </span>
              </Link>
              <p className="mono-label mobile-menu__status">
                <span className="status-dot status-dot--dark" aria-hidden="true" />
                In development · Desktop app
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
