import { getApiBaseUrl } from "@/app/config/env";
import type { DesktopAuthBindings } from "@/lib/desktopAuthBridge";

export { getApiBaseUrl };

export type RuntimeTarget = "desktop" | "web";

export interface PlatformInfo {
  target: RuntimeTarget;
  apiBaseUrl: string;
  version: string;
}

interface WailsDesktopBridge {
  GetAppInfo?: () => Promise<{ version: string; apiBaseUrl: string; platform: string }>;
  auth?: DesktopAuthBindings;
}

declare global {
  interface Window {
    __referenzoDesktop?: WailsDesktopBridge;
  }
}

export function detectRuntimeTarget(): RuntimeTarget {
  if (typeof window !== "undefined" && Boolean(window.__referenzoDesktop)) {
    return "desktop";
  }
  return "web";
}

export async function getPlatformInfo(): Promise<PlatformInfo> {
  const target = detectRuntimeTarget();
  if (target === "desktop" && window.__referenzoDesktop?.GetAppInfo) {
    try {
      const info = await window.__referenzoDesktop.GetAppInfo();
      return {
        target: "desktop",
        apiBaseUrl: info.apiBaseUrl || getApiBaseUrl(),
        version: info.version || "0.1.0",
      };
    } catch {
      return {
        target: "desktop",
        apiBaseUrl: getApiBaseUrl(),
        version: "0.1.0",
      };
    }
  }

  return {
    target: "web",
    apiBaseUrl: getApiBaseUrl(),
    version: "0.1.0",
  };
}
