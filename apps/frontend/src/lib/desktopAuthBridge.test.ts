import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createDesktopAuthController,
  DESKTOP_AUTH_SERVICE_FQN,
  type DesktopAuthBindings,
  type DesktopAuthStatus,
  isDesktopAuthAvailable,
  parseDesktopAuthStatus,
  resolveDesktopAuthBindings,
} from "./desktopAuthBridge";

function makeMockBindings(overrides: Partial<DesktopAuthBindings> = {}): DesktopAuthBindings {
  return {
    GetStatus: vi.fn(async () => ({ state: "signed_out" as const })),
    RestoreSession: vi.fn(async () => ({ state: "signed_out" as const })),
    StartLogin: vi.fn(async () => ({
      state: "signed_in" as const,
      user_id: "user-1",
      session_id: "sess-1",
    })),
    CancelLogin: vi.fn(async () => {}),
    RefreshSession: vi.fn(async () => ({
      state: "signed_in" as const,
      user_id: "user-1",
      session_id: "sess-1",
    })),
    Logout: vi.fn(async () => ({ state: "signed_out" as const })),
    ...overrides,
  };
}

describe("desktopAuthBridge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns null safely when Wails desktop bindings are unavailable (web runtime)", () => {
    expect(resolveDesktopAuthBindings()).toBeNull();
    expect(isDesktopAuthAvailable()).toBe(false);
  });

  it("strips unexpected secret fields via Zod schema parsing", () => {
    const parsed = parseDesktopAuthStatus({
      state: "signed_in",
      user_id: "user-1",
      session_id: "sess-1",
      access_token: "super-secret-access",
      refresh_token: "super-secret-refresh",
      code_verifier: "super-secret-verifier",
    });

    expect(parsed).toEqual({
      state: "signed_in",
      user_id: "user-1",
      session_id: "sess-1",
    });
    expect("access_token" in parsed).toBe(false);
    expect("refresh_token" in parsed).toBe(false);
    expect("code_verifier" in parsed).toBe(false);
  });

  it("returns explicit error status when runtime returns malformed payload", () => {
    const parsed = parseDesktopAuthStatus({ state: "unknown_state" });
    expect(parsed.state).toBe("error");
    expect(parsed.error).toContain("invalid authentication status");
  });

  it("resolves Wails Call.ByName adapter with exact service FQN", async () => {
    const byName = vi.fn(async (methodName: string) => {
      if (methodName === `${DESKTOP_AUTH_SERVICE_FQN}.RestoreSession`) {
        return { state: "signed_in", user_id: "u-wails", session_id: "s-wails" };
      }
      return { state: "signed_out" };
    });

    vi.stubGlobal("window", { wails: { Call: { ByName: byName } } });

    const bindings = resolveDesktopAuthBindings();
    expect(bindings).not.toBeNull();
    expect(isDesktopAuthAvailable()).toBe(true);

    const status = await bindings!.RestoreSession();
    expect(status).toEqual({
      state: "signed_in",
      user_id: "u-wails",
      session_id: "s-wails",
    });
    expect(byName).toHaveBeenCalledWith(`${DESKTOP_AUTH_SERVICE_FQN}.RestoreSession`);

    await bindings!.CancelLogin();
    expect(byName).toHaveBeenCalledWith(`${DESKTOP_AUTH_SERVICE_FQN}.CancelLogin`);
  });

  it("supports unauthenticated and authenticated startup restoration", async () => {
    const unauth = createDesktopAuthController(
      makeMockBindings({
        RestoreSession: vi.fn(async () => ({ state: "signed_out" as const })),
      }),
    );
    expect(unauth.getState().initializing).toBe(true);
    const s1 = await unauth.initialize();
    expect(s1.state).toBe("signed_out");
    expect(unauth.getState().initializing).toBe(false);

    const auth = createDesktopAuthController(
      makeMockBindings({
        RestoreSession: vi.fn(async () => ({
          state: "signed_in" as const,
          user_id: "u-restored",
          session_id: "s-restored",
        })),
      }),
    );
    const s2 = await auth.initialize();
    expect(s2).toEqual({
      state: "signed_in",
      user_id: "u-restored",
      session_id: "s-restored",
    });
  });

  it("prevents duplicate login submissions while authorizing", async () => {
    let resolveLogin!: (value: DesktopAuthStatus) => void;
    const startLoginMock = vi.fn(
      () =>
        new Promise<DesktopAuthStatus>((resolve) => {
          resolveLogin = resolve;
        }),
    );
    const cancelLoginMock = vi.fn(async () => {});
    const controller = createDesktopAuthController(
      makeMockBindings({
        StartLogin: startLoginMock,
        CancelLogin: cancelLoginMock,
      }),
    );

    const first = controller.startLogin();
    expect(controller.getState().loginPending).toBe(true);
    expect(controller.getState().status.state).toBe("authorizing");

    // Duplicate login call must be ignored.
    const second = await controller.startLogin();
    expect(second).toBeNull();
    expect(startLoginMock).toHaveBeenCalledTimes(1);

    await controller.cancelLogin();
    expect(cancelLoginMock).toHaveBeenCalledTimes(1);

    resolveLogin({ state: "signed_in", user_id: "u-1", session_id: "s-1" });
    const result = await first;
    expect(result?.state).toBe("signed_in");
    expect(controller.getState().loginPending).toBe(false);
  });

  it("handles browser launch failure and refresh failure cleanly", async () => {
    const controller = createDesktopAuthController(
      makeMockBindings({
        StartLogin: vi.fn(async () => ({
          state: "error" as const,
          error: "open browser failed: browser unavailable",
        })),
        RefreshSession: vi.fn(async () => {
          throw new Error("network timeout");
        }),
      }),
    );

    const loginRes = await controller.startLogin();
    expect(loginRes).toEqual({
      state: "error",
      error: "open browser failed: browser unavailable",
    });
    expect(controller.getState().loginPending).toBe(false);

    const refreshRes = await controller.refreshSession();
    expect(refreshRes).toEqual({
      state: "error",
      error: "network timeout",
    });
    expect(controller.getState().refreshPending).toBe(false);
  });

  it("prevents duplicate logout and clears local state even when logout throws", async () => {
    let rejectLogout!: (reason: Error) => void;
    const logoutMock = vi.fn(
      () =>
        new Promise<DesktopAuthStatus>((_, reject) => {
          rejectLogout = reject;
        }),
    );
    const controller = createDesktopAuthController(
      makeMockBindings({
        Logout: logoutMock,
      }),
    );

    const first = controller.logout();
    expect(controller.getState().logoutPending).toBe(true);

    const second = await controller.logout();
    expect(second).toBeNull();
    expect(logoutMock).toHaveBeenCalledTimes(1);

    rejectLogout(new Error("remote revocation unavailable"));
    const result = await first;
    expect(result).toEqual({
      state: "signed_out",
      error: "remote revocation unavailable",
    });
    expect(controller.getState().logoutPending).toBe(false);
  });
});
