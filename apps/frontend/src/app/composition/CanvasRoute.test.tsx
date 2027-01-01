import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useContextSpacesListQuery } from "@/hooks/context-spaces/useContextSpaces";
import { useWorkspacesQuery } from "@/hooks/workspaces/useWorkspaces";
import type { ContextSpace } from "@/types/api/contextSpaces";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";
import type { WorkspaceSummary } from "@/types/api/workspaces";
import { CanvasRoute } from "./CanvasRoute";

vi.mock("@/features/context-graph", () => ({
  CanvasPage: (props: {
    workspaceId: string;
    space: { id: string };
    focusNodeId?: string;
    onSelectTarget: (workspaceId: string, spaceId: string) => void;
    onBack: () => void;
  }) => (
    <div>
      <p data-testid="resolved-target">{`${props.workspaceId}:${props.space.id}`}</p>
      <p data-testid="resolved-focus">{props.focusNodeId ?? "none"}</p>
      <button type="button" onClick={() => props.onSelectTarget("ws-2", "space-2")}>
        switch-target
      </button>
      <button type="button" onClick={props.onBack}>
        page-back
      </button>
    </div>
  ),
}));

vi.mock("@/hooks/workspaces/useWorkspaces", () => ({
  useWorkspacesQuery: vi.fn(),
}));

vi.mock("@/hooks/context-spaces/useContextSpaces", () => ({
  useContextSpacesListQuery: vi.fn(),
}));

const WS_1: WorkspaceSummary = {
  id: "ws-1",
  name: "Workspace One",
  slug: "workspace-one",
  my_role: "owner",
  created_at: "2026-01-01T00:00:00Z",
};

const WS_2: WorkspaceSummary = {
  id: "ws-2",
  name: "Workspace Two",
  slug: "workspace-two",
  my_role: "owner",
  created_at: "2026-01-01T00:00:00Z",
};

function makeSpace(
  id: string,
  workspaceId: string,
  status: ContextSpace["status"] = "active",
): ContextSpace {
  return {
    id,
    workspace_id: workspaceId,
    space_version: 1,
    name: id,
    slug: id,
    description: "",
    icon: "",
    color: "",
    sort_order: 0,
    status,
    created_by: "user-1",
    created_by_type: "user",
    graph: {
      id: `graph-${id}`,
      context_space_id: id,
      workspace_id: workspaceId,
      graph_version: 1,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

const ARCHIVED_SPACE = makeSpace("space-archived", "ws-1", "archived");
const ACTIVE_SPACE = makeSpace("space-active", "ws-1");
const SPACE_1 = makeSpace("space-1", "ws-1");
const SPACE_2 = makeSpace("space-2", "ws-2");

interface QueryStub<T> {
  data?: T;
  isLoading?: boolean;
  error?: Error | null;
  refetch?: () => Promise<unknown>;
}

function mockWorkspacesQuery(stub: QueryStub<WorkspaceSummary[]>) {
  vi.mocked(useWorkspacesQuery).mockReturnValue({
    data: stub.data,
    isLoading: stub.isLoading ?? false,
    error: stub.error ?? null,
    refetch: stub.refetch ?? vi.fn(),
  } as unknown as ReturnType<typeof useWorkspacesQuery>);
}

function mockSpacesQuery(stub: QueryStub<ContextSpace[]>) {
  vi.mocked(useContextSpacesListQuery).mockReturnValue({
    data: stub.data,
    isLoading: stub.isLoading ?? false,
    error: stub.error ?? null,
    refetch: stub.refetch ?? vi.fn(),
  } as unknown as ReturnType<typeof useContextSpacesListQuery>);
}

function CanvasTargetHarness({
  onSelectTarget,
}: {
  onSelectTarget: (workspaceId: string, spaceId: string) => void;
}) {
  const [target, setTarget] = useState({ workspaceId: "ws-1", spaceId: "space-active" });
  return (
    <CanvasRoute
      workspaceId={target.workspaceId}
      spaceId={target.spaceId}
      onSelectTarget={(workspaceId, spaceId) => {
        onSelectTarget(workspaceId, spaceId);
        setTarget({ workspaceId, spaceId });
      }}
      onBack={vi.fn()}
    />
  );
}

describe("CanvasRoute composition", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceSelectionStore.setState({
      selectedWorkspaceId: "",
      selectedSpaceId: "",
    });
  });

  afterEach(cleanup);

  it("resolves fallback workspace and first active space, syncs selection, and forwards focus", async () => {
    const onSelectTarget = vi.fn();
    mockWorkspacesQuery({ data: [WS_1, WS_2] });
    mockSpacesQuery({ data: [ARCHIVED_SPACE, ACTIVE_SPACE] });

    render(
      <CanvasRoute
        focusNodeId="node-9"
        onSelectTarget={onSelectTarget}
        onBack={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("resolved-target")).toHaveTextContent("ws-1:space-active");
    });
    expect(screen.getByTestId("resolved-focus")).toHaveTextContent("node-9");
    expect(useContextSpacesListQuery).toHaveBeenCalledWith("ws-1", true);

    await waitFor(() => {
      expect(onSelectTarget).toHaveBeenCalledWith("ws-1", "space-active");
    });
    expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-1");
    expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("space-active");
  });

  it("preserves a valid URL target, syncs selection, and does not rewrite the URL", async () => {
    const onSelectTarget = vi.fn();
    useWorkspaceSelectionStore.setState({
      selectedWorkspaceId: "ws-1",
      selectedSpaceId: "space-1",
    });
    mockWorkspacesQuery({ data: [WS_1, WS_2] });
    mockSpacesQuery({ data: [SPACE_1, SPACE_2] });

    render(
      <CanvasRoute
        workspaceId="ws-2"
        spaceId="space-2"
        onSelectTarget={onSelectTarget}
        onBack={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("resolved-target")).toHaveTextContent("ws-2:space-2");
    });
    expect(useContextSpacesListQuery).toHaveBeenCalledWith("ws-2", true);
    await waitFor(() => {
      expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-2");
      expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("space-2");
    });
    expect(onSelectTarget).not.toHaveBeenCalled();
  });

  it("updates shared selection and notifies the host when switching targets from canvas chrome", async () => {
    const onSelectTarget = vi.fn();
    mockWorkspacesQuery({ data: [WS_1, WS_2] });
    mockSpacesQuery({ data: [ACTIVE_SPACE, SPACE_2] });

    render(<CanvasTargetHarness onSelectTarget={onSelectTarget} />);

    await waitFor(() => {
      expect(screen.getByTestId("resolved-target")).toHaveTextContent("ws-1:space-active");
    });

    fireEvent.click(screen.getByRole("button", { name: "switch-target" }));

    await waitFor(() => {
      expect(screen.getByTestId("resolved-target")).toHaveTextContent("ws-2:space-2");
    });
    expect(onSelectTarget).toHaveBeenCalledWith("ws-2", "space-2");
    expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-2");
    expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("space-2");
    expect(useContextSpacesListQuery).toHaveBeenCalledWith("ws-2", true);
  });

  it("shows the existing loading state while resolving spaces", () => {
    mockWorkspacesQuery({ data: [WS_1] });
    mockSpacesQuery({ isLoading: true });

    render(<CanvasRoute onSelectTarget={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByText("Loading Context Graph canvas…")).toBeInTheDocument();
    expect(useContextSpacesListQuery).toHaveBeenCalledWith("ws-1", true);
  });

  it("shows the existing error state and retries the failed query", () => {
    const refetch = vi.fn().mockResolvedValue(undefined);
    mockWorkspacesQuery({ data: [WS_1] });
    mockSpacesQuery({ error: new Error("boom"), refetch });

    render(<CanvasRoute onSelectTarget={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByText("Could not load the canvas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("shows the existing empty workspace and empty space states", () => {
    const onBack = vi.fn();
    mockWorkspacesQuery({ data: [] });
    mockSpacesQuery({ data: [] });
    const first = render(<CanvasRoute onSelectTarget={vi.fn()} onBack={onBack} />);

    expect(screen.getByText("No workspace yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to Dashboard" }));
    expect(onBack).toHaveBeenCalledTimes(1);

    first.unmount();
    mockWorkspacesQuery({ data: [WS_1] });
    mockSpacesQuery({ data: [] });
    render(<CanvasRoute onSelectTarget={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByText("No Context Space yet")).toBeInTheDocument();
  });

  it("forwards back navigation from the resolved page", async () => {
    const onBack = vi.fn();
    mockWorkspacesQuery({ data: [WS_1] });
    mockSpacesQuery({ data: [ACTIVE_SPACE] });

    render(<CanvasRoute onSelectTarget={vi.fn()} onBack={onBack} />);

    await waitFor(() => {
      expect(screen.getByTestId("resolved-target")).toHaveTextContent("ws-1:space-active");
    });
    fireEvent.click(screen.getByRole("button", { name: "page-back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
