import { AxiosError, type AxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useInspectorStore } from "@/store/useInspectorStore";
import { ApiClientError, cancelPendingRequests, httpClient } from "./api";
import {
  desktopAuthApi,
  getDesktopClientLabel,
  isValidLoopbackCallbackUrl,
  isValidTransactionId,
} from "./desktopAuthApi";

const SAMPLE_TX_ID = "11111111-2222-4333-8444-555555555555";

describe("desktopAuthApi helpers", () => {
  it("validates UUID transaction identifiers", () => {
    expect(isValidTransactionId(SAMPLE_TX_ID)).toBe(true);
    expect(isValidTransactionId(`  ${SAMPLE_TX_ID}  `)).toBe(true);
    expect(isValidTransactionId("")).toBe(false);
    expect(isValidTransactionId(null)).toBe(false);
    expect(isValidTransactionId("not-a-uuid")).toBe(false);
    expect(isValidTransactionId("11111111-2222-4333-8444-555555555555/extra")).toBe(false);
  });

  it("accepts only canonical loopback callback URLs", () => {
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:54321/oauth/callback?code=abc&state=xyz"),
    ).toBe(true);
    expect(
      isValidLoopbackCallbackUrl(
        "http://127.0.0.1:1/oauth/callback?error=access_denied&state=xyz",
      ),
    ).toBe(true);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:65535/oauth/callback?code=abc&state=xyz"),
    ).toBe(true);

    // Reject invalid schemes, hosts, ports, paths, userinfo, fragments, missing query.
    expect(isValidLoopbackCallbackUrl("")).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("https://127.0.0.1:54321/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://localhost:54321/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://evil.example:54321/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://user@127.0.0.1:54321/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:0/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:65536/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:05432/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1/oauth/callback?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:54321/other?code=abc&state=xyz"),
    ).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:54321/oauth/callback?code=abc#frag"),
    ).toBe(false);
    expect(isValidLoopbackCallbackUrl("http://127.0.0.1:54321/oauth/callback")).toBe(false);
    expect(
      isValidLoopbackCallbackUrl("http://127.0.0.1:54321/oauth/callback?code=abc "),
    ).toBe(false);
  });

  it("maps known client IDs without inventing labels for unknown clients", () => {
    expect(getDesktopClientLabel("referenzo-desktop")).toBe("Referenzo Desktop");
    expect(getDesktopClientLabel("custom-client")).toBe("custom-client");
  });
});

describe("desktopAuthApi requests & log suppression", () => {
  beforeEach(() => {
    useInspectorStore.getState().clearLogs();
  });

  afterEach(() => {
    cancelPendingRequests();
    vi.restoreAllMocks();
  });

  it("retrieves transaction metadata without writing to the inspector log", async () => {
    const spy = vi.spyOn(httpClient, "request").mockResolvedValue({
      status: 200,
      data: {
        success: true,
        request_id: "req-get",
        data: {
          transaction_id: SAMPLE_TX_ID,
          client_id: "referenzo-desktop",
          status: "pending",
          expires_at: "2027-01-01T00:05:00Z",
        },
      },
    });

    const tx = await desktopAuthApi.getTransaction(SAMPLE_TX_ID);

    expect(tx.transaction_id).toBe(SAMPLE_TX_ID);
    expect(tx.status).toBe("pending");
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        url: `/api/v1/auth/desktop/transactions/${SAMPLE_TX_ID}`,
      }),
    );
    expect(useInspectorStore.getState().logs).toHaveLength(0);
  });

  it("posts approval and suppresses redirect_url logging so code/state never leak", async () => {
    const callbackUrl = "http://127.0.0.1:54321/oauth/callback?code=secret-code&state=secret-state";
    const spy = vi.spyOn(httpClient, "request").mockResolvedValue({
      status: 200,
      data: {
        success: true,
        request_id: "req-approve",
        data: { redirect_url: callbackUrl },
      },
    });

    const res = await desktopAuthApi.approveTransaction(SAMPLE_TX_ID);

    expect(res.redirect_url).toBe(callbackUrl);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "POST",
        url: `/api/v1/auth/desktop/transactions/${SAMPLE_TX_ID}/approve`,
      }),
    );
    expect(useInspectorStore.getState().logs).toHaveLength(0);
  });

  it("posts denial and suppresses callback logging", async () => {
    const callbackUrl =
      "http://127.0.0.1:54321/oauth/callback?error=access_denied&state=secret-state";
    const spy = vi.spyOn(httpClient, "request").mockResolvedValue({
      status: 200,
      data: {
        success: true,
        request_id: "req-deny",
        data: { redirect_url: callbackUrl },
      },
    });

    const res = await desktopAuthApi.denyTransaction(SAMPLE_TX_ID);

    expect(res.redirect_url).toBe(callbackUrl);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "POST",
        url: `/api/v1/auth/desktop/transactions/${SAMPLE_TX_ID}/deny`,
      }),
    );
    expect(useInspectorStore.getState().logs).toHaveLength(0);
  });

  it("surfaces ApiClientError with status on backend conflicts without logging", async () => {
    vi.spyOn(httpClient, "request").mockImplementation((_config: AxiosRequestConfig) => {
      const err = new AxiosError("conflict", "ERR_BAD_REQUEST");
      err.response = {
        status: 409,
        statusText: "Conflict",
        headers: {},
        config: {} as never,
        data: {
          success: false,
          request_id: "req-409",
          error: {
            code: "CONFLICT",
            message: "Authorization transaction is no longer pending",
            retryable: false,
          },
        },
      };
      return Promise.reject(err);
    });

    await expect(desktopAuthApi.approveTransaction(SAMPLE_TX_ID)).rejects.toMatchObject({
      name: "ApiClientError",
      status: 409,
      code: "CONFLICT",
    } satisfies Partial<ApiClientError>);
    expect(useInspectorStore.getState().logs).toHaveLength(0);
  });
});
