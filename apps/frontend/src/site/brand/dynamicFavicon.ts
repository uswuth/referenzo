/**
 * Updates the document favicon dynamically using the live Material 3 Expressive
 * color tokens (`--md-sys-color-primary` & `--md-sys-color-on-primary`) so the
 * browser tab icon always mirrors the active theme and seed color.
 */
export function syncDynamicFavicon(sourceEl: HTMLElement | null): void {
  if (typeof document === "undefined" || !sourceEl) return;

  const styles = getComputedStyle(sourceEl);
  const bg = styles.getPropertyValue("--md-sys-color-primary").trim() || "#6750A4";
  const fg = styles.getPropertyValue("--md-sys-color-on-primary").trim() || "#FFFFFF";

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none">`,
    `<rect width="160" height="160" rx="36" fill="${bg}"/>`,
    `<path d="M30 28 C30 23.6 33.6 20 38 20 H58 L76 132 C76 134.7 73.8 137 71 137 H52 C47.6 137 44 133.4 44 129 L30 28 Z" fill="${fg}"/>`,
    `<path d="M70 70 L108 32 C111.5 28.5 117.2 28.5 120.7 32 L130 41.3 C133.5 44.8 133.5 50.5 130 54 L90 92 Z" fill="${fg}"/>`,
    `<circle cx="114" cy="116" r="12.5" fill="${fg}" opacity="0.82"/>`,
    `</svg>`,
  ].join("");

  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.type = "image/svg+xml";
  link.href = href;
}
