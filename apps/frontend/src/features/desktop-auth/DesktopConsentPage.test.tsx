import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { ApiClientError } from "@/lib/api";
import type { DesktopTransactionMetadata } from "@/lib/desktopAuthApi";
import { DesktopConsentPage } from "./DesktopConsentPage";

const VALID_TX_ID = "11111111-2222-4333-8444-555555555555";
const FUTURE_ISO = new Date(Date.now() + 5 * 60 * 1000).toISOString();
const PAST_ISO = new Date(Date.now() - 60 * 1000).toISOString();

function renderWithClient(
  transactionId: string | null,
  seed?: (client: QueryClient) => void,
): string {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnMount: false,
        staleTime: Number.POSITIVE_INFINITY,
      },
    },
  });
  seed?.(queryClient);

  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <DesktopConsentPage
        transactionId={transactionId}
        accountLabel="dev@referenzo.xyz"
        onNavigateHome={() => {}}
        onRedirect={() => {}}
      />
    </QueryClientProvider>,
  );
}

function seedTransaction(tx: DesktopTransactionMetadata) {
  return (client: QueryClient) => {
    client.setQueryData(["desktop-auth-transaction", tx.transaction_id], tx);
  };
}

describe("DesktopConsentPage rendering states", () => {
  it("renders invalid request state when transaction_id is missing or malformed", () => {
    const missingHtml = renderWithClient(null);
    expect(missingHtml).toContain("Missing or invalid authorization request");
    expect(missingHtml).toContain("Invalid Request");
    expect(missingHtml).toContain("Return to Referenzo");

    const badHtml = renderWithClient("not-a-valid-uuid");
    expect(badHtml).toContain("Missing or invalid authorization request");
  });

  it("renders an accessible loading state while transaction status is fetching", () => {
    const html = renderWithClient(VALID_TX_ID);
    expect(html).toContain('role="status"');
    expect(html).toContain("Checking authorization request");
  });

  it("renders consent actions and verified metadata for a pending transaction", () => {
    const html = renderWithClient(
      VALID_TX_ID,
      seedTransaction({
        transaction_id: VALID_TX_ID,
        client_id: "referenzo-desktop",
        status: "pending",
        expires_at: FUTURE_ISO,
      }),
    );

    expect(html).toContain("Authorize Referenzo Desktop");
    expect(html).toContain("referenzo-desktop");
    expect(html).toContain("dev@referenzo.xyz");
    expect(html).toContain("Pending approval");
    expect(html).toContain(">Approve<");
    expect(html).toContain(">Deny<");
    expect(html).toContain("<h1");
  });

  it("renders expired state for backend expired status and past pending timestamps", () => {
    const expiredHtml = renderWithClient(
      VALID_TX_ID,
      seedTransaction({
        transaction_id: VALID_TX_ID,
        client_id: "referenzo-desktop",
        status: "expired",
        expires_at: PAST_ISO,
      }),
    );
    expect(expiredHtml).toContain("Authorization request expired");
    expect(expiredHtml).not.toContain(">Approve<");

    const pastPendingHtml = renderWithClient(
      VALID_TX_ID,
      seedTransaction({
        transaction_id: VALID_TX_ID,
        client_id: "referenzo-desktop",
        status: "pending",
        expires_at: PAST_ISO,
      }),
    );
    expect(pastPendingHtml).toContain("Authorization request expired");
    expect(pastPendingHtml).not.toContain(">Approve<");
  });

  it("renders terminal denied, consumed, and already-approved states without action buttons", () => {
    const deniedHtml = renderWithClient(
      VALID_TX_ID,
      seedTransaction({
        transaction_id: VALID_TX_ID,
        client_id: "referenzo-desktop",
        status: "denied",
        expires_at: FUTURE_ISO,
      }),
    );
    expect(deniedHtml).toContain("Authorization request denied");
    expect(deniedHtml).not.toContain(">Approve<");

    const consumedHtml = renderWithClient(
      VALID_TX_ID,
      seedTransaction({
        transaction_id: VALID_TX_ID,
        client_id: "referenzo-desktop",
        status: "consumed",
        expires_at: FUTURE_ISO,
      }),
    );
    expect(consumedHtml).toContain("Authorization request already completed");
    expect(consumedHtml).not.toContain(">Approve<");

    const approvedHtml = renderWithClient(
      VALID_TX_ID,
      seedTransaction({
        transaction_id: VALID_TX_ID,
        client_id: "referenzo-desktop",
        status: "approved",
        expires_at: FUTURE_ISO,
      }),
    );
    expect(approvedHtml).toContain("Authorization already approved");
    expect(approvedHtml).not.toContain(">Approve<");
  });

  it("renders error alert with retry only for recoverable errors", async () => {
    const notFoundClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          retryOnMount: false,
          refetchOnMount: false,
          staleTime: Number.POSITIVE_INFINITY,
        },
      },
    });
    await notFoundClient
      .fetchQuery({
        queryKey: ["desktop-auth-transaction", VALID_TX_ID],
        queryFn: () =>
          Promise.reject(
            new ApiClientError({
              message: "Authorization transaction not found",
              code: "NOT_FOUND",
              status: 404,
              requestId: "req-404",
            }),
          ),
      })
      .catch(() => {});

    const notFoundHtml = renderToStaticMarkup(
      <QueryClientProvider client={notFoundClient}>
        <DesktopConsentPage
          transactionId={VALID_TX_ID}
          accountLabel="dev@referenzo.xyz"
          onNavigateHome={() => {}}
          onRedirect={() => {}}
        />
      </QueryClientProvider>,
    );
    expect(notFoundHtml).toContain('role="alert"');
    expect(notFoundHtml).toContain("Authorization request not found");
    expect(notFoundHtml).not.toContain("Try again");

    const networkClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          retryOnMount: false,
          refetchOnMount: false,
          staleTime: Number.POSITIVE_INFINITY,
        },
      },
    });
    await networkClient
      .fetchQuery({
        queryKey: ["desktop-auth-transaction", VALID_TX_ID],
        queryFn: () =>
          Promise.reject(
            new ApiClientError({
              message: "Backend server unreachable",
              code: "NETWORK_ERROR",
              status: 0,
              requestId: "",
              retryable: true,
            }),
          ),
      })
      .catch(() => {});

    const networkHtml = renderToStaticMarkup(
      <QueryClientProvider client={networkClient}>
        <DesktopConsentPage
          transactionId={VALID_TX_ID}
          accountLabel="dev@referenzo.xyz"
          onNavigateHome={() => {}}
          onRedirect={() => {}}
        />
      </QueryClientProvider>,
    );
    expect(networkHtml).toContain('role="alert"');
    expect(networkHtml).toContain("Unable to load authorization request");
    expect(networkHtml).toContain("Try again");
  });
});
