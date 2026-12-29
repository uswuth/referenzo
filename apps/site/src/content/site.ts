import type { RouteMatch } from "@/lib/router";

export const SITE_NAME = "Referenzo";

export function pageTitle(route: RouteMatch): string {
  switch (route.kind) {
    case "home":
      return "Referenzo — Think in structure. Build with context.";
    case "product":
      return "Product — Referenzo";
    case "docs":
      return "Documentation — Referenzo";
    case "pricing":
      return "Pricing — Referenzo";
    case "download":
      return "Download — Referenzo";
    case "login":
      return "Sign in — Referenzo";
    default:
      return "Page not found — Referenzo";
  }
}
