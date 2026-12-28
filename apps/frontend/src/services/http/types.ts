export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface HttpLogEntry {
  method: HttpMethod;
  path: string;
  status: number;
  ok: boolean;
  durationMs: number;
  requestId: string;
  payload: unknown;
}

export interface HttpLogListener {
  onLog: (entry: HttpLogEntry) => void;
  onClear?: () => void;
}

export interface RequestOptions {
  /** External AbortSignal (e.g. from TanStack Query or component lifecycle). */
  signal?: AbortSignal;
  /** Cancel any previous in-flight request sharing the same cancelKey (default: true for GET). */
  cancelPrevious?: boolean;
  /** Group key for cancellation (defaults to `${method}:${pathWithoutQuery}`). */
  cancelKey?: string;
  /**
   * When true, this request runs in the background and is NEVER aborted by newer
   * requests or `cancelPendingRequests()` (e.g. long-running generation tasks).
   */
  background?: boolean;
  /**
   * When true, skips recording this request/response in the registered log listener
   * (e.g. OAuth callbacks carrying one-time authorization codes or state).
   */
  suppressLog?: boolean;
  /**
   * When true, disables automatic single-flight `/auth/refresh` handling for 401 responses.
   */
  skipAuthRefresh?: boolean;
  /**
   * Controls whether a request is retried once after a successful `/auth/refresh`.
   * Defaults to `true` for idempotent GET requests and `false` for mutations.
   */
  retryOnAuthRefresh?: boolean;
}
