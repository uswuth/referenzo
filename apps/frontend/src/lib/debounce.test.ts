import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { debounce } from "./debounce";

describe("debounce", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("coalesces rapid calls into a single invocation with the latest args", () => {
    const spy = vi.fn();
    const fn = debounce(spy, 200);

    fn("a");
    fn("ab");
    fn("abc");
    expect(spy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(199);
    expect(spy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("abc");
  });

  it("cancels pending invocation on cancel()", () => {
    const spy = vi.fn();
    const fn = debounce(spy, 200);

    fn("x");
    fn.cancel();
    vi.advanceTimersByTime(500);
    expect(spy).not.toHaveBeenCalled();
  });

  it("invokes immediately on flush()", () => {
    const spy = vi.fn();
    const fn = debounce(spy, 200);

    fn("ready");
    expect(spy).not.toHaveBeenCalled();
    fn.flush();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("ready");

    vi.advanceTimersByTime(500);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
