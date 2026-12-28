import { z } from "zod";

export const DESKTOP_AUTH_SERVICE_FQN = "referenzo/desktop.DesktopAuthBinding";

export const desktopAuthStateSchema = z.enum(["signed_out", "authorizing", "signed_in", "error"]);

export type DesktopAuthState = z.infer<typeof desktopAuthStateSchema>;

/**
 * Mirrors Go `auth.AuthStatus`.
 * Uses Zod parsing to strip any unexpected fields so secret values can never
 * leak into React state even if a bridge misbehaves.
 */
export const desktopAuthStatusSchema = z.object({
  state: desktopAuthStateSchema,
  user_id: z.string().optional(),
  session_id: z.string().optional(),
  error: z.string().optional(),
});

export type DesktopAuthStatus = z.infer<typeof desktopAuthStatusSchema>;

export interface DesktopAuthBindings {
  GetStatus: () => Promise<DesktopAuthStatus>;
  RestoreSession: () => Promise<DesktopAuthStatus>;
  StartLogin: () => Promise<DesktopAuthStatus>;
  CancelLogin: () => Promise<void> | void;
  RefreshSession: () => Promise<DesktopAuthStatus>;
  Logout: () => Promise<DesktopAuthStatus>;
}

interface WailsCallRuntime {
  Call?: {
    ByName?: (methodName: string, ...args: unknown[]) => Promise<unknown>;
  };
}

declare global {
  interface Window {
    _wails?: unknown;
    wails?: WailsCallRuntime;
  }
}

export const DEFAULT_SIGNED_OUT_STATUS: DesktopAuthStatus = {
  state: "signed_out",
};

export function parseDesktopAuthStatus(raw: unknown): DesktopAuthStatus {
  const parsed = desktopAuthStatusSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      state: "error",
      error: "Received invalid authentication status from desktop runtime.",
    };
  }
  return parsed.data;
}

export function formatDesktopAuthError(err: unknown): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return "Desktop authentication request failed.";
}

function createWailsByNameAdapter(byName: (methodName: string, ...args: unknown[]) => Promise<unknown>): DesktopAuthBindings {
  const invoke = async (method: string): Promise<DesktopAuthStatus> => {
    const raw = await byName(`${DESKTOP_AUTH_SERVICE_FQN}.${method}`);
    return parseDesktopAuthStatus(raw);
  };
  return {
    GetStatus: () => invoke("GetStatus"),
    RestoreSession: () => invoke("RestoreSession"),
    StartLogin: () => invoke("StartLogin"),
    CancelLogin: async () => {
      await byName(`${DESKTOP_AUTH_SERVICE_FQN}.CancelLogin`);
    },
    RefreshSession: () => invoke("RefreshSession"),
    Logout: () => invoke("Logout"),
  };
}

/**
 * Returns typed bindings when running inside the Wails desktop runtime, or null
 * in normal web browsers. Never throws when desktop bindings are unavailable.
 */
export function resolveDesktopAuthBindings(): DesktopAuthBindings | null {
  if (typeof window === "undefined") {
    return null;
  }
  const direct = window.__referenzoDesktop?.auth;
  if (direct && typeof direct.GetStatus === "function" && typeof direct.StartLogin === "function") {
    return {
      GetStatus: async () => parseDesktopAuthStatus(await direct.GetStatus()),
      RestoreSession: async () => parseDesktopAuthStatus(await direct.RestoreSession()),
      StartLogin: async () => parseDesktopAuthStatus(await direct.StartLogin()),
      CancelLogin: () => direct.CancelLogin(),
      RefreshSession: async () => parseDesktopAuthStatus(await direct.RefreshSession()),
      Logout: async () => parseDesktopAuthStatus(await direct.Logout()),
    };
  }
  const byName = window.wails?.Call?.ByName;
  if (typeof byName === "function") {
    return createWailsByNameAdapter(byName);
  }
  return null;
}

export function isDesktopAuthAvailable(): boolean {
  return resolveDesktopAuthBindings() !== null;
}

export interface DesktopAuthControllerState {
  status: DesktopAuthStatus;
  initializing: boolean;
  loginPending: boolean;
  logoutPending: boolean;
  refreshPending: boolean;
}

export function createInitialDesktopAuthState(): DesktopAuthControllerState {
  return {
    status: DEFAULT_SIGNED_OUT_STATUS,
    initializing: true,
    loginPending: false,
    logoutPending: false,
    refreshPending: false,
  };
}

/**
 * Framework-agnostic controller around DesktopAuthBindings.
 * Enforces single-flight guards for login, logout, and refresh so duplicate
 * clicks or concurrent calls cannot trigger competing native OAuth flows.
 */
export function createDesktopAuthController(bindings: DesktopAuthBindings) {
  let state: DesktopAuthControllerState = createInitialDesktopAuthState();
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const setState = (patch: Partial<DesktopAuthControllerState>) => {
    state = { ...state, ...patch };
    emit();
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async initialize(): Promise<DesktopAuthStatus> {
      setState({ initializing: true });
      try {
        const next = parseDesktopAuthStatus(await bindings.RestoreSession());
        setState({ status: next, initializing: false });
        return next;
      } catch (err) {
        const fallback: DesktopAuthStatus = {
          state: "error",
          error: formatDesktopAuthError(err),
        };
        setState({ status: fallback, initializing: false });
        return fallback;
      }
    },
    async startLogin(): Promise<DesktopAuthStatus | null> {
      if (state.loginPending || state.logoutPending) {
        return null;
      }
      setState({
        loginPending: true,
        status: { state: "authorizing" },
      });
      try {
        const next = parseDesktopAuthStatus(await bindings.StartLogin());
        setState({ status: next, loginPending: false });
        return next;
      } catch (err) {
        const fallback: DesktopAuthStatus = {
          state: "error",
          error: formatDesktopAuthError(err),
        };
        setState({ status: fallback, loginPending: false });
        return fallback;
      }
    },
    async cancelLogin(): Promise<void> {
      if (!state.loginPending) {
        return;
      }
      try {
        await bindings.CancelLogin();
      } catch {
        // Ignore cancellation errors; StartLogin resolves with final status.
      }
    },
    async refreshSession(): Promise<DesktopAuthStatus | null> {
      if (state.refreshPending || state.loginPending || state.logoutPending) {
        return null;
      }
      setState({ refreshPending: true });
      try {
        const next = parseDesktopAuthStatus(await bindings.RefreshSession());
        setState({ status: next, refreshPending: false });
        return next;
      } catch (err) {
        const fallback: DesktopAuthStatus = {
          state: "error",
          error: formatDesktopAuthError(err),
        };
        setState({ status: fallback, refreshPending: false });
        return fallback;
      }
    },
    async logout(): Promise<DesktopAuthStatus | null> {
      if (state.logoutPending) {
        return null;
      }
      setState({ logoutPending: true });
      try {
        const next = parseDesktopAuthStatus(await bindings.Logout());
        setState({ status: next, logoutPending: false, loginPending: false });
        return next;
      } catch (err) {
        const fallback: DesktopAuthStatus = {
          state: "signed_out",
          error: formatDesktopAuthError(err),
        };
        setState({ status: fallback, logoutPending: false, loginPending: false });
        return fallback;
      }
    },
  };
}
