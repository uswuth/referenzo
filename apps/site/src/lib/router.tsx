import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

export type RouteKind =
  | "home"
  | "product"
  | "docs"
  | "pricing"
  | "download"
  | "login"
  | "not-found";

export type RouteMatch = {
  kind: RouteKind;
  pathname: string;
  params: Record<string, string>;
};

type RouterContextValue = {
  route: RouteMatch;
  navigate: (to: string, options?: { replace?: boolean }) => void;
};

const RouterContext = createContext<RouterContextValue | null>(null);

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const clean = pathname.split(/[?#]/, 1)[0] || "/";
  const withLead = clean.startsWith("/") ? clean : `/${clean}`;
  if (withLead.length > 1 && withLead.endsWith("/")) return withLead.slice(0, -1);
  return withLead;
}

export function matchRoute(pathname: string): RouteMatch {
  const normalized = normalizePathname(pathname);
  if (normalized === "/") return { kind: "home", pathname: normalized, params: {} };
  if (normalized === "/product") return { kind: "product", pathname: normalized, params: {} };
  if (normalized === "/pricing") return { kind: "pricing", pathname: normalized, params: {} };
  if (normalized === "/download") return { kind: "download", pathname: normalized, params: {} };
  if (normalized === "/login") return { kind: "login", pathname: normalized, params: {} };
  if (normalized === "/docs") return { kind: "docs", pathname: normalized, params: { slug: "introduction" } };
  if (normalized.startsWith("/docs/")) {
    const slug = normalized.slice("/docs/".length).replace(/\/+$/, "");
    return { kind: "docs", pathname: normalized, params: { slug: slug || "introduction" } };
  }
  return { kind: "not-found", pathname: normalized, params: {} };
}

function scrollToHash(hash: string, behavior: ScrollBehavior) {
  const id = hash.replace(/^#/, "");
  if (!id) return false;
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior, block: "start" });
  return true;
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<RouteMatch>(() => matchRoute(window.location.pathname));

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const url = new URL(to, window.location.origin);
    const next = normalizePathname(url.pathname);
    const current = normalizePathname(window.location.pathname);
    const nextHref = `${next}${url.search}${url.hash}`;

    if (options?.replace) {
      window.history.replaceState({ scrollY: window.scrollY }, "", nextHref);
    } else if (next !== current || url.search !== window.location.search || url.hash !== window.location.hash) {
      window.history.pushState({ scrollY: 0 }, "", nextHref);
    } else if (url.hash) {
      window.history.replaceState({ scrollY: window.scrollY }, "", nextHref);
    }

    if (next !== current) {
      setRoute(matchRoute(next));
    } else if (url.hash) {
      scrollToHash(url.hash, "smooth");
    } else {
      setRoute(matchRoute(next));
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(matchRoute(window.location.pathname));
      const hash = window.location.hash;
      if (hash) {
        window.requestAnimationFrame(() => {
          if (!scrollToHash(hash, "auto")) window.scrollTo({ top: 0, left: 0, behavior: "auto" });
        });
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      window.requestAnimationFrame(() => {
        scrollToHash(hash, "auto");
      });
    }
  }, []);

  const value = useMemo(() => ({ route, navigate }), [route, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error("useRouter must be used inside RouterProvider");
  return ctx;
}

export function useRoute() {
  return useRouter().route;
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  replace?: boolean;
};

export function Link({ to, replace, onClick, href, ...props }: LinkProps) {
  const { navigate } = useRouter();
  const url = new URL(to, window.location.origin);
  const resolved = `${normalizePathname(url.pathname)}${url.search}${url.hash}`;

  return (
    <a
      href={href ?? resolved}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(to, { replace });
      }}
      {...props}
    />
  );
}
