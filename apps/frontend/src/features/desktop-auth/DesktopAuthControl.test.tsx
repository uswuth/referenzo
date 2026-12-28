import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import type { DesktopAuthBindings } from "@/lib/desktopAuthBridge";
import { DesktopAuthControl } from "./DesktopAuthControl";

function mockBindings(): DesktopAuthBindings {
  return {
    GetStatus: vi.fn(async () => ({ state: "signed_out" as const })),
    RestoreSession: vi.fn(async () => ({ state: "signed_out" as const })),
    StartLogin: vi.fn(async () => ({ state: "signed_in" as const, user_id: "u-1" })),
    CancelLogin: vi.fn(async () => {}),
    RefreshSession: vi.fn(async () => ({ state: "signed_in" as const, user_id: "u-1" })),
    Logout: vi.fn(async () => ({ state: "signed_out" as const })),
  };
}

describe("DesktopAuthControl rendering", () => {
  it("renders nothing when desktop bindings are unavailable (web runtime)", () => {
    const html = renderToStaticMarkup(<DesktopAuthControl bindings={null} />);
    expect(html).toBe("");
  });

  it("renders accessible desktop login card with status badge when bindings exist", () => {
    const html = renderToStaticMarkup(<DesktopAuthControl bindings={mockBindings()} />);
    expect(html).toContain("Desktop Session (OAuth PKCE)");
    expect(html).toContain('role="status"');
    expect(html).toContain("Restoring…");
    expect(html).toContain("Sign in with Browser");
    expect(html).not.toContain("access_token");
    expect(html).not.toContain("refresh_token");
  });

  it("renders compact sidebar strip when compact is enabled", () => {
    const html = renderToStaticMarkup(<DesktopAuthControl bindings={mockBindings()} compact />);
    expect(html).toContain("Desktop Auth");
    expect(html).toContain('role="status"');
    expect(html).toContain("Desktop Login");
  });
});
