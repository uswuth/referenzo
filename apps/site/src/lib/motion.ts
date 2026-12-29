import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

let activeLenis: Lenis | null = null;
let lenisTicker: ((time: number) => void) | null = null;

export function getLenis(): Lenis | null {
  return activeLenis;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function initLenis(): Lenis | null {
  if (typeof window === "undefined" || prefersReducedMotion()) return null;
  if (activeLenis) return activeLenis;

  activeLenis = new Lenis({
    autoRaf: false,
    lerp: 0.085,
    wheelMultiplier: 0.95,
    smoothWheel: true,
    anchors: true,
  });

  activeLenis.on("scroll", ScrollTrigger.update);
  lenisTicker = (time: number) => {
    activeLenis?.raf(time * 1000);
  };
  gsap.ticker.add(lenisTicker);
  gsap.ticker.lagSmoothing(0);

  return activeLenis;
}

export function destroyLenis() {
  if (lenisTicker) {
    gsap.ticker.remove(lenisTicker);
    lenisTicker = null;
  }
  activeLenis?.destroy();
  activeLenis = null;
}

/**
 * Runs the page-scoped motion system.
 * Lenis is managed separately so route changes don't recreate smooth scroll.
 */
export function initPageMotion(root: HTMLElement = document.body): () => void {
  if (typeof window === "undefined") return () => {};

  const doc = document.documentElement;

  if (prefersReducedMotion()) {
    doc.classList.remove("motion-enabled");
    return () => {};
  }

  doc.classList.add("motion-enabled");

  const ctx = gsap.context(() => {
    /* ---------- Hero entrance (short, immediate) ---------- */
    const heroLines = gsap.utils.toArray<HTMLElement>("[data-hero] .line");
    const heroFades = gsap.utils.toArray<HTMLElement>("[data-hero-fade]");
    const heroStage = root.querySelector<HTMLElement>("[data-hero-stage]");

    if (heroLines.length || heroFades.length || heroStage) {
      const heroTl = gsap.timeline({ defaults: { ease: "power4.out" }, delay: 0.06 });
      if (heroLines.length) {
        heroTl.to(heroLines, { yPercent: 0, duration: 1.05, stagger: 0.075 }, 0);
      }
      if (heroFades.length) {
        heroTl.to(heroFades, { opacity: 1, y: 0, duration: 0.85, stagger: 0.07 }, 0.28);
      }
      if (heroStage) {
        heroTl.to(heroStage, { opacity: 1, duration: 1.15, ease: "power3.out" }, 0.18);
      }
    }

    /* ---------- Grouped scroll reveals ---------- */
    const groups = gsap.utils.toArray<HTMLElement>("[data-reveal-group]");
    const grouped = new Set<HTMLElement>();
    groups.forEach((group) => {
      const items = Array.from(group.querySelectorAll<HTMLElement>("[data-reveal]"));
      if (!items.length) return;
      items.forEach((item) => grouped.add(item));

      gsap.to(items, {
        opacity: 1,
        y: 0,
        x: 0,
        scale: 1,
        duration: 0.95,
        ease: "power4.out",
        stagger: 0.075,
        scrollTrigger: {
          trigger: group,
          start: "top 84%",
          once: true,
        },
      });
    });

    /* ---------- Individual scroll reveals ---------- */
    const singles = gsap.utils
      .toArray<HTMLElement>("[data-reveal]")
      .filter((el) => !grouped.has(el));
    singles.forEach((el) => {
      const delay = Number(el.dataset.revealDelay ?? 0);
      gsap.to(el, {
        opacity: 1,
        y: 0,
        x: 0,
        scale: 1,
        duration: 0.95,
        delay,
        ease: "power4.out",
        scrollTrigger: {
          trigger: el,
          start: "top 86%",
          once: true,
        },
      });
    });

    /* ---------- Masked line reveals ---------- */
    gsap.utils.toArray<HTMLElement>("[data-motion-lines]").forEach((container) => {
      if (container.matches("[data-hero]") || container.closest("[data-hero]")) return;
      const lines = Array.from(container.querySelectorAll<HTMLElement>(".line"));
      if (!lines.length) return;
      gsap.to(lines, {
        yPercent: 0,
        duration: 1.1,
        ease: "power4.out",
        stagger: 0.11,
        scrollTrigger: {
          trigger: container,
          start: "top 80%",
          once: true,
        },
      });
    });

    /* ---------- Word reveals ---------- */
    gsap.utils.toArray<HTMLElement>("[data-reveal-words]").forEach((container) => {
      const words = Array.from(container.querySelectorAll<HTMLElement>(".word"));
      if (!words.length) return;
      gsap.to(words, {
        yPercent: 0,
        duration: 0.95,
        ease: "power4.out",
        stagger: 0.035,
        scrollTrigger: {
          trigger: container,
          start: "top 82%",
          once: true,
        },
      });
    });

    /* ---------- Drawn SVG lines ---------- */
    const drawGroups = gsap.utils.toArray<HTMLElement>("[data-draw-scope]");
    drawGroups.forEach((scope) => {
      const paths = Array.from(scope.querySelectorAll<SVGGeometryElement>("[data-draw]"));
      if (!paths.length) return;

      const lengths = paths.map((path) => {
        try {
          return Math.max(1, path.getTotalLength());
        } catch {
          return 300;
        }
      });

      gsap.set(paths, {
        strokeDasharray: (i: number) => lengths[i],
        strokeDashoffset: (i: number) => lengths[i],
        opacity: 0,
      });

      gsap.to(paths, {
        strokeDashoffset: 0,
        opacity: 1,
        duration: 1.35,
        ease: "power2.inOut",
        stagger: 0.08,
        onComplete: () => {
          paths.forEach((path) => {
            const isProposalWire = path.classList.contains("connect__wire--write");
            gsap.set(path, {
              strokeDasharray: isProposalWire ? "5 5" : "none",
              strokeDashoffset: 0,
            });
          });
        },
        scrollTrigger: {
          trigger: scope,
          start: "top 78%",
          once: true,
        },
      });
    });

    /* ---------- Subtle parallax ---------- */
    gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((layer) => {
      const speed = Number(layer.dataset.parallax ?? 0.08);
      const trigger = layer.closest<HTMLElement>("[data-parallax-scope]") ?? layer;
      gsap.fromTo(
        layer,
        { yPercent: -speed * 100 * 0.5 },
        {
          yPercent: speed * 100 * 0.5,
          ease: "none",
          scrollTrigger: {
            trigger,
            start: "top bottom",
            end: "bottom top",
            scrub: 1.1,
            invalidateOnRefresh: true,
          },
        },
      );
    });
  }, root);

  const refresh = () => ScrollTrigger.refresh();
  window.addEventListener("load", refresh);
  if (document.fonts?.ready) {
    document.fonts.ready.then(refresh).catch(() => {});
  }
  const refreshTimer = window.setTimeout(refresh, 600);

  return () => {
    window.removeEventListener("load", refresh);
    window.clearTimeout(refreshTimer);
    ctx.revert();
  };
}

// Back-compat export name used by old code paths; now delegates to page motion.
export function initMotion(): () => void {
  initLenis();
  return initPageMotion(document.body);
}
