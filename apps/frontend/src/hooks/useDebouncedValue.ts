import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_DEBOUNCE_MS, debounce, type DebouncedFunction } from "@/lib/debounce";

/**
 * Returns a debounced copy of `value` that updates only after `delayMs` ms of inactivity.
 */
export function useDebouncedValue<T>(value: T, delayMs: number = DEFAULT_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Returns a stable debounced callback that always invokes the latest `fn` reference
 * and cancels pending invocations automatically on unmount.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useDebouncedCallback<T extends (...args: any[]) => void>(
  fn: T,
  delayMs: number = DEFAULT_DEBOUNCE_MS,
): DebouncedFunction<T> {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const debounced = useMemo(
    () => debounce((...args: Parameters<T>) => fnRef.current(...args), delayMs),
    [delayMs],
  );

  useEffect(() => {
    return () => debounced.cancel();
  }, [debounced]);

  return debounced;
}
