import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useFocusNodeRequest } from "./useFocusNodeRequest";

const NODES = [{ id: "node-1" }, { id: "node-2" }];

describe("useFocusNodeRequest", () => {
  it("waits for graph initialization before applying and consuming the request", () => {
    const onFocus = vi.fn();
    const onConsumed = vi.fn();
    const { rerender } = renderHook(
      (props: { focusNodeId?: string; ready: boolean }) =>
        useFocusNodeRequest({
          focusNodeId: props.focusNodeId,
          ready: props.ready,
          nodes: NODES,
          onFocus,
          onConsumed,
        }),
      { initialProps: { focusNodeId: "node-1", ready: false } },
    );

    expect(onFocus).not.toHaveBeenCalled();
    expect(onConsumed).not.toHaveBeenCalled();

    rerender({ focusNodeId: "node-1", ready: true });

    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledWith({ id: "node-1" });
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("does not reapply a consumed request when callbacks change", () => {
    const firstFocus = vi.fn();
    const firstConsumed = vi.fn();
    const { rerender } = renderHook(
      (props: { focusNodeId?: string; onFocus: (node: { id: string }) => void }) =>
        useFocusNodeRequest({
          focusNodeId: props.focusNodeId,
          ready: true,
          nodes: NODES,
          onFocus: props.onFocus,
          onConsumed: firstConsumed,
        }),
      {
        initialProps: {
          focusNodeId: "node-1" as string | undefined,
          onFocus: firstFocus,
        },
      },
    );

    expect(firstFocus).toHaveBeenCalledTimes(1);
    expect(firstConsumed).toHaveBeenCalledTimes(1);

    const nextFocus = vi.fn();
    rerender({ focusNodeId: "node-1", onFocus: nextFocus });

    expect(nextFocus).not.toHaveBeenCalled();
    expect(firstConsumed).toHaveBeenCalledTimes(1);

    rerender({ focusNodeId: undefined, onFocus: nextFocus });
    rerender({ focusNodeId: "node-1", onFocus: nextFocus });

    expect(nextFocus).toHaveBeenCalledTimes(1);
    expect(nextFocus).toHaveBeenCalledWith({ id: "node-1" });
    expect(firstConsumed).toHaveBeenCalledTimes(2);
  });

  it("acknowledges a missing node only after graph initialization completes", () => {
    const onFocus = vi.fn();
    const onConsumed = vi.fn();
    renderHook(() =>
      useFocusNodeRequest({
        focusNodeId: "missing-node",
        ready: true,
        nodes: NODES,
        onFocus,
        onConsumed,
      }),
    );

    expect(onFocus).not.toHaveBeenCalled();
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });
});
