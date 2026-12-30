import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { LogIn, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { scrollToTopInstant } from "@/hooks/useSmoothScroll";
import { useAppearanceStore } from "@/store/useAppearanceStore";
import { WavyProgressRail } from "./m3/M3Primitives";
import "../../styles/m3/m3-expressive-tokens.css";
import "../../styles/m3/referenzo-tokens.css";
import "../../styles/m3/m3-shared.css";
import { REFERENZO_GITHUB_URL } from "../data/productContent";
import { SiteFooter } from "../components/SiteFooter";
import { syncDynamicFavicon } from "../brand/dynamicFavicon";
import { ReferenzoWarmLogo } from "../brand/WarmWordmark";
import { DocsPage } from "../pages/DocsPage";
import { DownloadPage } from "../pages/DownloadPage";
import { FeaturesPage } from "../pages/FeaturesPage";
import { PricingPage } from "../pages/PricingPage";
import type { SiteSubPage } from "../pages/pageTypes";
import { HomePage } from "../pages/HomePage";
import { GitHubIcon } from "./GitHubIcon";
import "../../styles/site/site-shared.css";
import "../../styles/site/site-motion.css";

interface SiteShellProps {
  pathname: string;
  onNavigate: (path: string) => void;
}

const SUB_PAGES = new Set(["features", "pricing", "download", "docs"]);

export function isSiteRoute(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return true;
  if (parts[0] === "site-1") return true;
  return SUB_PAGES.has(parts[0]);
}

function parseSitePage(pathname: string): SiteSubPage {
  const parts = pathname.split("/").filter(Boolean);
  const sub = parts[0] === "site-1" ? parts[1] : parts[0];
  if (
    sub === "features" ||
    sub === "pricing" ||
    sub === "download" ||
    sub === "docs"
  ) {
    return sub;
  }
  return "home";
}

function buildSitePath(page: SiteSubPage): string {
  return page === "home" ? "/" : `/${page}`;
}

export function SiteShell({ pathname, onNavigate }: SiteShellProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const theme = useAppearanceStore((state) => state.theme);
  const m3Seed = useAppearanceStore((state) => state.m3Seed);
  const transparency = useAppearanceStore((state) => state.transparency);
  const reducedMotion = useAppearanceStore((state) => state.reducedMotion);
  const setTheme = useAppearanceStore((state) => state.setTheme);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [railOnPrimary, setRailOnPrimary] = useState(false);

  const page = parseSitePage(pathname);

  useGSAP(
    () => {
      if (reducedMotion) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".rfz-site-nav",
          { y: -20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.68,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );
      });
      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [reducedMotion] },
  );

  useEffect(() => {
    scrollToTopInstant();
    const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(raf);
  }, [page]);

  useEffect(() => {
    // Sync browser tab favicon with live M3 Expressive primary/on-primary tokens
    const raf = requestAnimationFrame(() => syncDynamicFavicon(rootRef.current));
    return () => cancelAnimationFrame(raf);
  }, [theme, m3Seed]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 64);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, y / max)));

      // Detect whether the rail is hovering over the primary purple flood/band so contrast stays crisp
      let overPrimary = false;
      const railY = 82;
      const band = document.querySelector<HTMLElement>(".rfz-seamless-band");
      if (band) {
        const br = band.getBoundingClientRect();
        if (br.top <= railY && br.bottom >= railY) overPrimary = true;
      }
      const flood = document.querySelector<HTMLElement>(".rfz-flood-fade");
      if (!overPrimary && flood) {
        const opacity = parseFloat(getComputedStyle(flood).opacity || "0");
        const fr = flood.getBoundingClientRect();
        if (opacity > 0.45 && fr.top <= railY && fr.bottom >= railY) overPrimary = true;
      }
      setRailOnPrimary(overPrimary);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [page]);

  const goPage = (nextPage: SiteSubPage) => {
    scrollToTopInstant();
    onNavigate(buildSitePath(nextPage));
  };
  const openApp = () => onNavigate("/app");

  return (
    <div
      ref={rootRef}
      className="m3-root rfz-site"
      data-m3-theme={theme}
      data-m3-seed={m3Seed}
      data-transparency={String(transparency)}
      data-reduced-motion={String(reducedMotion)}
    >
      {/* Collapsing Floating Tonal Pill Header */}
      <div className="rfz-site-nav-wrap">
        <header className="rfz-site-nav" data-scrolled={scrolled}>
          <button
            type="button"
            className="rfz-site-brand"
            onClick={() => goPage("home")}
            aria-label="Referenzo home"
          >
            <ReferenzoWarmLogo variant="wordmark" size={28} tone="dynamic" animate="none" />
          </button>

          <nav className="rfz-site-links" aria-label="Primary">
            {(
              [
                { id: "features", label: "Features" },
                { id: "pricing", label: "Pricing" },
                { id: "download", label: "Download" },
                { id: "docs", label: "Docs" },
              ] as Array<{ id: SiteSubPage; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                className="rfz-site-link"
                data-active={page === item.id}
                onClick={() => goPage(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="rfz-site-actions">
            <a
              href="/app"
              target="_blank"
              rel="noopener noreferrer"
              className="rfz-site-login-btn"
              aria-label="Log in to Referenzo (opens in a new tab)"
            >
              <LogIn size={15} aria-hidden="true" />
              <span>Log in</span>
            </a>

            <a
              href={REFERENZO_GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="rfz-site-github-btn"
              aria-label="Open Referenzo on GitHub"
            >
              <GitHubIcon size={15} />
              <span>GitHub</span>
            </a>
          </div>
        </header>

        <div className="rfz-site-rail-wrap" data-visible={scrolled}>
          <WavyProgressRail
            progress={scrollProgress}
            strokeWidth={3}
            trackColor={
              railOnPrimary
                ? "color-mix(in srgb, var(--md-sys-color-on-primary) 28%, transparent)"
                : "var(--md-sys-color-surface-container-highest)"
            }
            activeColor={
              railOnPrimary
                ? "var(--md-sys-color-on-primary)"
                : "var(--md-sys-color-primary)"
            }
          />
        </div>
      </div>

      {/* Page Body — Atlas is the single primary product site */}
      {page === "home" ? <HomePage onGoPage={goPage} /> : null}
      {page === "features" ? <FeaturesPage onGoPage={goPage} /> : null}
      {page === "pricing" ? <PricingPage onGoPage={goPage} /> : null}
      {page === "download" ? <DownloadPage onGoPage={goPage} onOpenApp={openApp} /> : null}
      {page === "docs" ? <DocsPage onGoPage={goPage} /> : null}

      {/* Locked F1 Bento Trio Footer */}
      <SiteFooter currentPage={page} onGoPage={goPage} />

      {/* Discreet Floating Theme Toggle */}
      <nav className="m3-switcher" aria-label="Theme switcher">
        <button
          type="button"
          className="m3-switcher__icon-btn"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        >
          {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </nav>
    </div>
  );
}
