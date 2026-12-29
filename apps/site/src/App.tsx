import { useEffect, useRef, useState } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { StatusDialogProvider } from "@/components/StatusDialog";
import { destroyLenis, getLenis, initLenis, initPageMotion, prefersReducedMotion } from "@/lib/motion";
import { RouterProvider, useRoute } from "@/lib/router";
import { DocsPage } from "@/pages/DocsPage";
import { DownloadPage } from "@/pages/DownloadPage";
import { HomePage } from "@/pages/HomePage";
import { LoginPage } from "@/pages/LoginPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PricingPage } from "@/pages/PricingPage";
import { ProductPage } from "@/pages/ProductPage";
import { SITE_NAME, pageTitle } from "@/content/site";

function RouteView() {
  const route = useRoute();
  switch (route.kind) {
    case "home":
      return <HomePage />;
    case "product":
      return <ProductPage />;
    case "docs":
      return <DocsPage slug={route.params.slug ?? "introduction"} />;
    case "pricing":
      return <PricingPage />;
    case "download":
      return <DownloadPage />;
    case "login":
      return <LoginPage />;
    default:
      return <NotFoundPage />;
  }
}

function AppShell() {
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const [transitioning, setTransitioning] = useState(false);

  useEffect(() => {
    initLenis();
    return () => {
      destroyLenis();
    };
  }, []);

  useEffect(() => {
    document.title = pageTitle(route);
    const meta = document.querySelector('meta[name="description"]');
    const description =
      route.kind === "home"
        ? "Referenzo is a visual workspace for ideas, projects, systems and AI. Connect project knowledge, structure and external AI tools through one connected environment."
        : `${SITE_NAME} — ${pageTitle(route).replace(` — ${SITE_NAME}`, "")}.`;
    if (meta) meta.setAttribute("content", description);
  }, [route]);

  useEffect(() => {
    const root = mainRef.current;
    if (!root) return;

    // Route transition: short, reduced-motion safe.
    const reduce = prefersReducedMotion();
    let timer = 0;
    if (!reduce) {
      setTransitioning(true);
      timer = window.setTimeout(() => setTransitioning(false), 260);
    }

    // Scroll handling for route changes.
    const hash = window.location.hash;
    if (hash) {
      window.requestAnimationFrame(() => {
        const id = hash.replace(/^#/, "");
        const el = id ? document.getElementById(id) : null;
        if (el) {
          const lenis = getLenis();
          if (lenis) lenis.scrollTo(el, { immediate: reduce, offset: 0 });
          else el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
          return;
        }
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      });
    } else {
      const lenis = getLenis();
      if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
      else window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }

    const cleanup = initPageMotion(root);
    // refresh after paint for layout/images
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });

    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
      cleanup();
    };
  }, [route.kind, route.pathname, route.params.slug]);

  return (
    <StatusDialogProvider>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className={`route-shell${transitioning ? " is-transitioning" : ""}`} data-route={route.kind}>
        <Header />
        <main id="main" className="site-main" tabIndex={-1} ref={mainRef} key={route.pathname}>
          <RouteView />
        </main>
        <Footer />
        <div className="route-transition" aria-hidden="true">
          <span className="route-transition__label">{SITE_NAME}</span>
        </div>
      </div>
    </StatusDialogProvider>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AppShell />
    </RouterProvider>
  );
}
