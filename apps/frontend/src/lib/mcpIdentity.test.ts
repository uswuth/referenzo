import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  FALLBACK_CLIENT_LABEL,
  clearMCPIdentityCache,
  getCatalogManifest,
  isSafeIconSrc,
  isValidSvgContent,
  matchCatalogEntry,
  normalizeMCPClient,
  resolveMCPIdentity,
  sanitizeSvgMarkup,
} from "./mcpIdentity";

describe("mcpIdentity", () => {
  beforeEach(() => {
    clearMCPIdentityCache();
  });

  it("1. resolves known MCP client with a local catalog logo", () => {
    const client = normalizeMCPClient({ id: "c1", name: "Claude Code", version: "1.2.0" });
    const resolved = resolveMCPIdentity(client, "dark");

    expect(resolved.displayName).toBe("Claude Code");
    expect(resolved.vendor).toBe("Anthropic");
    expect(resolved.identitySource).toBe("icon-catalog");
    expect(resolved.useFallbackAvatar).toBe(false);
    expect(resolved.iconSrc).toBeTruthy();
  });

  it("2. falls back for unknown MCP client while preserving declared name", () => {
    const client = normalizeMCPClient({ id: "u1", name: "My Internal Agent", version: "0.9.0" });
    const resolved = resolveMCPIdentity(client, "dark");

    expect(resolved.displayName).toBe("My Internal Agent");
    expect(resolved.vendor).toBeUndefined();
    expect(resolved.identitySource).toBe("fallback");
    expect(resolved.useFallbackAvatar).toBe(true);
    expect(resolved.iconSrc).toBeUndefined();
  });

  it("3. uses fallback label when client has an avatar but no name", () => {
    const client = normalizeMCPClient({
      id: "no-name",
      name: "   ",
      icons: [{ src: "https://example.com/icon.svg" }],
    });
    const resolved = resolveMCPIdentity(client, "dark");

    expect(resolved.displayName).toBe(FALLBACK_CLIENT_LABEL);
    expect(resolved.identitySource).toBe("mcp-client-icon");
    expect(resolved.iconSrc).toBe("https://example.com/icon.svg");
    expect(resolved.useFallbackAvatar).toBe(false);
  });

  it("4. keeps declared name and uses fallback avatar when icon is missing", () => {
    const client = normalizeMCPClient({ id: "no-icon", name: "Custom Harness" });
    const resolved = resolveMCPIdentity(client, "light");

    expect(resolved.displayName).toBe("Custom Harness");
    expect(resolved.identitySource).toBe("fallback");
    expect(resolved.useFallbackAvatar).toBe(true);
  });

  it("5. uses both fallback label and fallback avatar when neither is provided", () => {
    const client = normalizeMCPClient({ id: "empty" });
    const resolved = resolveMCPIdentity(client, "dark");

    expect(resolved.displayName).toBe(FALLBACK_CLIENT_LABEL);
    expect(resolved.identitySource).toBe("fallback");
    expect(resolved.useFallbackAvatar).toBe(true);
  });

  it("6. rejects invalid or unsafe SVG content and unsafe icon URLs", () => {
    expect(isValidSvgContent("<svg><script>alert(1)</script></svg>")).toBe(false);
    expect(isValidSvgContent('<svg onload="alert(1)"></svg>')).toBe(false);
    expect(isValidSvgContent("<svg><foreignObject></foreignObject></svg>")).toBe(false);
    expect(isValidSvgContent("not an svg")).toBe(false);
    expect(sanitizeSvgMarkup('<svg><script>x()</script><path d="M0 0"/></svg>')).toBe(
      '<svg><path d="M0 0"/></svg>',
    );

    expect(isSafeIconSrc("javascript:alert(1)")).toBe(false);
    expect(isSafeIconSrc("http://insecure.example/a.svg")).toBe(false);
    expect(isSafeIconSrc("//evil.example/a.svg")).toBe(false);
    expect(isSafeIconSrc("data:text/html,<script>1</script>")).toBe(false);
    expect(isSafeIconSrc("https://safe.example/icon.svg")).toBe(true);
    expect(isSafeIconSrc("/assets/local.svg")).toBe(true);
  });

  it("8 & 9. selects light or dark client icon variants based on active theme", () => {
    const client = normalizeMCPClient({
      id: "themed-agent",
      name: "Themed Agent",
      icons: [
        { src: "https://example.com/dark.svg", theme: "dark" },
        { src: "https://example.com/light.svg", theme: "light" },
      ],
    });

    expect(resolveMCPIdentity(client, "dark").iconSrc).toBe("https://example.com/dark.svg");
    expect(resolveMCPIdentity(client, "light").iconSrc).toBe("https://example.com/light.svg");
  });

  it("14. prevents duplicate slugs in catalog manifest and caches resolutions", () => {
    const manifest = getCatalogManifest();
    const slugs = manifest.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(matchCatalogEntry("unknown-ambiguous-tool-xyz")).toBeNull();

    const client = normalizeMCPClient({ id: "cache-test", name: "Cursor" });
    const first = resolveMCPIdentity(client, "dark");
    const second = resolveMCPIdentity(client, "dark");
    expect(second).toBe(first);
  });
});
