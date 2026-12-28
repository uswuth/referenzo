import type { HttpMethod, RequestOptions } from "./types";

const inFlightControllers = new Map<string, AbortController>();

export function defaultCancelKey(method: HttpMethod, path: string): string {
  const basePath = path.split("?")[0] ?? path;
  return `${method}:${basePath}`;
}

export interface ManagedCancellation {
  signal: AbortSignal | undefined;
  cleanup: () => void;
}

export function registerRequestCancellation(
  method: HttpMethod,
  path: string,
  options?: RequestOptions,
): ManagedCancellation {
  const isBackground = options?.background === true;
  if (isBackground) {
    return {
      signal: options?.signal,
      cleanup: () => {},
    };
  }

  const shouldCancelPrevious = options?.cancelPrevious ?? method === "GET";
  const cancelKey = options?.cancelKey ?? defaultCancelKey(method, path);

  if (shouldCancelPrevious) {
    const existing = inFlightControllers.get(cancelKey);
    if (existing) {
      existing.abort("superseded");
      inFlightControllers.delete(cancelKey);
    }
  }

  const controller = new AbortController();
  inFlightControllers.set(cancelKey, controller);

  let detachExternalAbort: (() => void) | null = null;
  if (options?.signal) {
    if (options.signal.aborted) {
      controller.abort(options.signal.reason);
    } else {
      const onExternalAbort = () => controller.abort(options.signal?.reason);
      options.signal.addEventListener("abort", onExternalAbort, { once: true });
      detachExternalAbort = () => options.signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      detachExternalAbort?.();
      if (inFlightControllers.get(cancelKey) === controller) {
        inFlightControllers.delete(cancelKey);
      }
    },
  };
}

/**
 * Gracefully aborts all tracked non-background in-flight API requests.
 * Background requests (`background: true`) are intentionally left running.
 */
export function cancelPendingRequests(keyPrefix?: string): number {
  let cancelled = 0;
  for (const [key, controller] of inFlightControllers.entries()) {
    if (!keyPrefix || key.startsWith(keyPrefix)) {
      controller.abort("navigation");
      inFlightControllers.delete(key);
      cancelled++;
    }
  }
  return cancelled;
}

export function getInFlightRequestCount(): number {
  return inFlightControllers.size;
}
