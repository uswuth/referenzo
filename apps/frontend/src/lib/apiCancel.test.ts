import { AxiosError, type AxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import {
  apiRequest,
  cancelPendingRequests,
  getInFlightRequestCount,
  httpClient,
  isCancelledError,
} from "./api";

const okSchema = z.object({ ok: z.boolean() });

function mockSlowRequest() {
  const signals: Array<AbortSignal | undefined> = [];
  const spy = vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
    const signal = config.signal as AbortSignal | undefined;
    signals.push(signal);
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new AxiosError("canceled", "ERR_CANCELED"));
        return;
      }
      signal?.addEventListener(
        "abort",
        () => reject(new AxiosError("canceled", "ERR_CANCELED")),
        { once: true },
      );
      setTimeout(() => {
        resolve({
          status: 200,
          data: { success: true, data: { ok: true }, request_id: "req-1" },
        });
      }, 200);
    });
  });
  return { spy, signals };
}

describe("apiRequest cancellation & background control", () => {
  afterEach(() => {
    cancelPendingRequests();
    vi.restoreAllMocks();
  });

  it("aborts the previous in-flight request when a newer one uses the same cancelKey", async () => {
    const { signals } = mockSlowRequest();

    const first = apiRequest("GET", "/search?q=a", okSchema, undefined, { cancelKey: "search" });
    const second = apiRequest("GET", "/search?q=ab", okSchema, undefined, { cancelKey: "search" });

    await expect(first).rejects.toSatisfy((err) => isCancelledError(err));
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    await expect(second).resolves.toEqual({ ok: true });
    expect(getInFlightRequestCount()).toBe(0);
  });

  it("keeps background: true requests alive across newer calls and cancelPendingRequests()", async () => {
    const { signals } = mockSlowRequest();

    const bgTask = apiRequest("POST", "/generate", okSchema, { prompt: "hi" }, {
      background: true,
      cancelKey: "gen",
    });
    const fgReq = apiRequest("GET", "/generate", okSchema, undefined, { cancelKey: "gen" });

    cancelPendingRequests();

    await expect(fgReq).rejects.toSatisfy((err) => isCancelledError(err));
    expect(signals[0]).toBeUndefined();
    expect(signals[1]?.aborted).toBe(true);
    await expect(bgTask).resolves.toEqual({ ok: true });
  });
});
