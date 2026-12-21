import catalogManifest from "@/assets/mcp-agents/catalog/manifest.json";

export const FALLBACK_CLIENT_LABEL = "MCP Connection";
const MAX_SVG_BYTES = 256 * 1024;

export type MCPConnectionStatus =
  | "connected"
  | "connecting"
  | "disconnected"
  | "error"
  | "unknown";

export type MCPIdentitySource =
  | "mcp-client-info"
  | "mcp-client-icon"
  | "icon-catalog"
  | "fallback";

export interface MCPClientIcon {
  src: string;
  mimeType?: string;
  sizes?: string[];
  theme?: "light" | "dark";
}

export interface MCPClientIdentity {
  id: string;
  name: string;
  version?: string;
  title?: string;
  vendor?: string;
  websiteUrl?: string;
  protocolVersion?: string;
  icons?: MCPClientIcon[];
  identitySource: MCPIdentitySource;
  /** True only when the client declared a usable non-empty name/title. */
  hasDeclaredName?: boolean;
}

export interface RawMCPClientMetadata {
  id?: string;
  name?: string | null;
  version?: string | null;
  title?: string | null;
  websiteUrl?: string | null;
  protocolVersion?: string | null;
  icons?: Array<{
    src?: string | null;
    mimeType?: string | null;
    sizes?: string[] | null;
    theme?: "light" | "dark" | null;
  }> | null;
}

export interface MCPCatalogEntry {
  slug: string;
  canonicalName: string;
  vendor: string;
  file: string;
  source: string;
  sourceRef: string;
  license: string;
  websiteUrl?: string;
  aliases: string[];
}

export interface ResolvedMCPIdentity {
  displayName: string;
  vendor?: string;
  version?: string;
  websiteUrl?: string;
  iconSrc?: string;
  iconSource?: string;
  iconLicense?: string;
  identitySource: MCPIdentitySource;
  useFallbackAvatar: boolean;
}

const catalogModules = import.meta.glob<string>("../assets/mcp-agents/catalog/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

const catalogByFile = new Map<string, string>();
for (const [modulePath, assetUrl] of Object.entries(catalogModules)) {
  const filename = modulePath.split("/").pop();
  if (filename) {
    catalogByFile.set(filename.toLowerCase(), assetUrl);
  }
}

const catalogEntries: MCPCatalogEntry[] = catalogManifest.entries;

const resolutionCache = new Map<string, ResolvedMCPIdentity>();

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Validates that an image URL is safe to render in `<img src>`.
 * Allows HTTPS URLs, approved local asset paths, or Vite-bundled SVG/raster URLs.
 */
export function isSafeIconSrc(raw?: string | null): boolean {
  if (!raw) return false;
  const src = raw.trim();
  if (!src) return false;

  // Allow relative root paths for bundled local assets (reject protocol-relative "//").
  if (src.startsWith("/") && !src.startsWith("//")) {
    return !src.toLowerCase().includes("javascript:");
  }

  // Allow base64 or utf-8 data URIs strictly for safe image MIME types (never html).
  if (src.startsWith("data:")) {
    return /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/i.test(src) && !/<script/i.test(src);
  }

  try {
    const parsed = new URL(src);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Basic safety validation for SVG markup before storing or using it. */
export function isValidSvgContent(markup: string): boolean {
  if (!markup || markup.length > MAX_SVG_BYTES) return false;
  const trimmed = markup.trim();
  if (!/<svg[\s>]/i.test(trimmed) || !/<\/svg>\s*$/i.test(trimmed)) return false;
  if (/<script[\s>]/i.test(trimmed)) return false;
  if (/<foreignObject[\s>]/i.test(trimmed)) return false;
  if (/\son[a-z]+\s*=/i.test(trimmed)) return false;
  if (/javascript:/i.test(trimmed)) return false;
  return true;
}

/** Strips unsafe constructs from SVG markup while preserving valid vector geometry. */
export function sanitizeSvgMarkup(markup: string): string | null {
  if (!markup || markup.length > MAX_SVG_BYTES) return null;
  const cleaned = markup
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, "");

  return isValidSvgContent(cleaned) ? cleaned.trim() : null;
}

/** Normalizes untrusted MCP clientInfo metadata into Referenzo's identity model. */
export function normalizeMCPClient(raw: RawMCPClientMetadata): MCPClientIdentity {
  const cleanTitle = raw.title?.trim() || undefined;
  const cleanName = raw.name?.trim() || undefined;
  const displayName = cleanTitle || cleanName || FALLBACK_CLIENT_LABEL;
  const hasDeclaredName = Boolean(cleanTitle || cleanName);

  const safeIcons: MCPClientIcon[] = [];
  if (Array.isArray(raw.icons)) {
    for (const icon of raw.icons) {
      if (icon?.src && isSafeIconSrc(icon.src)) {
        safeIcons.push({
          src: icon.src.trim(),
          mimeType: icon.mimeType ?? undefined,
          sizes: icon.sizes ?? undefined,
          theme: icon.theme ?? undefined,
        });
      }
    }
  }

  let websiteUrl: string | undefined;
  if (raw.websiteUrl && isSafeIconSrc(raw.websiteUrl)) {
    try {
      const u = new URL(raw.websiteUrl.trim());
      if (u.protocol === "https:") {
        websiteUrl = u.toString();
      }
    } catch {
      websiteUrl = undefined;
    }
  }

  const identitySource: MCPIdentitySource =
    safeIcons.length > 0
      ? "mcp-client-icon"
      : hasDeclaredName
        ? "mcp-client-info"
        : "fallback";

  return {
    id: raw.id?.trim() || `mcp-${normalizeKey(displayName) || "unknown"}`,
    name: displayName,
    version: raw.version?.trim() || undefined,
    title: cleanTitle,
    websiteUrl,
    protocolVersion: raw.protocolVersion?.trim() || undefined,
    icons: safeIcons.length > 0 ? safeIcons : undefined,
    identitySource,
    hasDeclaredName,
  };
}

/**
 * Matches a client name/title against the local catalog manifest using:
 * 1. Exact slug or canonical name match
 * 2. High-confidence normalized alias match (never loose substring guesswork)
 */
export function matchCatalogEntry(
  candidateName: string,
  entries: MCPCatalogEntry[] = catalogEntries,
): MCPCatalogEntry | null {
  const normalized = normalizeKey(candidateName);
  if (!normalized || normalized === normalizeKey(FALLBACK_CLIENT_LABEL)) {
    return null;
  }

  // Exact slug or canonical name match
  for (const entry of entries) {
    if (
      normalizeKey(entry.slug) === normalized ||
      normalizeKey(entry.canonicalName) === normalized
    ) {
      return entry;
    }
  }

  // Exact normalized alias match (high confidence only)
  for (const entry of entries) {
    if (entry.aliases.some((alias) => normalizeKey(alias) === normalized)) {
      return entry;
    }
  }

  return null;
}

function pickClientIcon(
  icons: MCPClientIcon[] | undefined,
  theme: "light" | "dark",
): MCPClientIcon | undefined {
  if (!icons || icons.length === 0) return undefined;
  const themed = icons.find((icon) => icon.theme === theme && isSafeIconSrc(icon.src));
  if (themed) return themed;
  return icons.find((icon) => !icon.theme && isSafeIconSrc(icon.src)) ?? icons.find((i) => isSafeIconSrc(i.src));
}

function cacheKey(client: MCPClientIdentity, theme: "light" | "dark"): string {
  const iconSig = client.icons?.map((i) => `${i.theme ?? "any"}:${i.src}`).join("|") ?? "";
  return `${client.id}::${client.name}::${client.title ?? ""}::${client.version ?? ""}::${theme}::${iconSig}`;
}

/**
 * Resolves the display identity and avatar source following strict priority:
 * 1. Valid MCP client-supplied icon
 * 2. Exact match from local catalog manifest
 * 3. High-confidence alias match from local catalog manifest
 * 4. Custom Referenzo animated fallback avatar
 */
export function resolveMCPIdentity(
  client: MCPClientIdentity,
  theme: "light" | "dark" = "dark",
): ResolvedMCPIdentity {
  const key = cacheKey(client, theme);
  const cached = resolutionCache.get(key);
  if (cached) return cached;

  const rawName = (client.title || client.name || "").trim();
  const displayName = rawName || FALLBACK_CLIENT_LABEL;

  // Priority 1: valid client-supplied icon
  const clientIcon = pickClientIcon(client.icons, theme);
  if (clientIcon) {
    const resolved: ResolvedMCPIdentity = {
      displayName,
      vendor: client.vendor,
      version: client.version,
      websiteUrl: client.websiteUrl,
      iconSrc: clientIcon.src,
      iconSource: "mcp-client-icon",
      identitySource: "mcp-client-icon",
      useFallbackAvatar: false,
    };
    resolutionCache.set(key, resolved);
    return resolved;
  }

  // Priority 2 & 3: exact or high-confidence alias match in local catalog
  const matched =
    matchCatalogEntry(client.name) ?? (client.title ? matchCatalogEntry(client.title) : null);
  if (matched) {
    const assetUrl = catalogByFile.get(matched.file.toLowerCase());
    if (assetUrl && isSafeIconSrc(assetUrl)) {
      const resolved: ResolvedMCPIdentity = {
        displayName: rawName || matched.canonicalName,
        vendor: client.vendor ?? matched.vendor,
        version: client.version,
        websiteUrl: client.websiteUrl ?? matched.websiteUrl,
        iconSrc: assetUrl,
        iconSource: matched.source,
        iconLicense: matched.license,
        identitySource: "icon-catalog",
        useFallbackAvatar: false,
      };
      resolutionCache.set(key, resolved);
      return resolved;
    }
  }

  // Priority 4: fallback animated avatar (preserving client-declared name when present)
  const resolved: ResolvedMCPIdentity = {
    displayName,
    vendor: client.vendor,
    version: client.version,
    websiteUrl: client.websiteUrl,
    identitySource: "fallback",
    useFallbackAvatar: true,
  };
  resolutionCache.set(key, resolved);
  return resolved;
}

export function clearMCPIdentityCache(): void {
  resolutionCache.clear();
}

export function getCatalogManifest(): MCPCatalogEntry[] {
  return catalogEntries;
}

const fallbackVariants = ["bot", "spark", "orb", "chip"] as const;
export type FallbackAvatarVariant = (typeof fallbackVariants)[number];

/** Deterministically maps a client ID to one of the 4 animated fallback variants. */
export function selectFallbackVariant(seed: string): FallbackAvatarVariant {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return fallbackVariants[hash % fallbackVariants.length];
}
