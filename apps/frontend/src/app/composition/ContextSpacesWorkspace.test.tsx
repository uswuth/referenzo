import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { ContextSpace } from "@/types/api/contextSpaces";
import { ContextSpacesWorkspace } from "./ContextSpacesWorkspace";

const SPACE: ContextSpace = {
  id: "space-1",
  workspace_id: "ws-1",
  space_version: 1,
  name: "Space One",
  slug: "space-one",
  description: "",
  icon: "",
  color: "",
  sort_order: 0,
  status: "active",
  created_by: "user-1",
  created_by_type: "user",
  graph: {
    id: "graph-1",
    context_space_id: "space-1",
    workspace_id: "ws-1",
    graph_version: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

vi.mock("@/features/context-spaces", () => ({
  ContextSpacesPage: ({
    onOpenCanvas,
    onOpenDirectives,
    onOpenAssets,
    onOpenProposals,
    onOpenVerification,
  }: {
    onOpenCanvas: (space: ContextSpace) => void;
    onOpenDirectives: (space: ContextSpace) => void;
    onOpenAssets: (space: ContextSpace) => void;
    onOpenProposals: (space: ContextSpace) => void;
    onOpenVerification: (space: ContextSpace) => void;
  }) => (
    <div>
      <button type="button" onClick={() => onOpenCanvas(SPACE)}>
        open-canvas
      </button>
      <button type="button" onClick={() => onOpenDirectives(SPACE)}>
        open-directives
      </button>
      <button type="button" onClick={() => onOpenAssets(SPACE)}>
        open-assets
      </button>
      <button type="button" onClick={() => onOpenProposals(SPACE)}>
        open-proposals
      </button>
      <button type="button" onClick={() => onOpenVerification(SPACE)}>
        open-verification
      </button>
    </div>
  ),
}));

vi.mock("@/features/directives", () => ({
  DirectivesPage: ({
    onBack,
    onOpenGraph,
  }: {
    onBack: () => void;
    onOpenGraph: (focusNodeId?: string) => void;
  }) => (
    <div>
      <p>directives-surface</p>
      <button type="button" onClick={() => onOpenGraph("node-7")}>
        focus-node
      </button>
      <button type="button" onClick={() => onOpenGraph()}>
        open-graph
      </button>
      <button type="button" onClick={onBack}>
        back
      </button>
    </div>
  ),
}));

vi.mock("@/features/assets", () => ({
  AssetsPage: ({ onBack }: { onBack: () => void }) => (
    <div>
      <p>assets-surface</p>
      <button type="button" onClick={onBack}>
        back
      </button>
    </div>
  ),
}));

vi.mock("@/features/proposals", () => ({
  ProposalsPage: ({ onBack }: { onBack: () => void }) => (
    <div>
      <p>proposals-surface</p>
      <button type="button" onClick={onBack}>
        back
      </button>
    </div>
  ),
}));

vi.mock("@/features/verification", () => ({
  VerificationPage: ({ onBack }: { onBack: () => void }) => (
    <div>
      <p>verification-surface</p>
      <button type="button" onClick={onBack}>
        back
      </button>
    </div>
  ),
}));

describe("ContextSpacesWorkspace composition", () => {
  afterEach(cleanup);

  it("owns subpage navigation and returns to the dashboard on back", async () => {
    render(<ContextSpacesWorkspace onOpenCanvas={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "open-assets" }));
    expect(await screen.findByText("assets-surface")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(await screen.findByRole("button", { name: "open-directives" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "open-proposals" }));
    expect(await screen.findByText("proposals-surface")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(await screen.findByRole("button", { name: "open-verification" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "open-verification" }));
    expect(await screen.findByText("verification-surface")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(await screen.findByRole("button", { name: "open-assets" })).toBeInTheDocument();
  });

  it("forwards a directives focus request to canvas open and clears the subpage", async () => {
    const onOpenCanvas = vi.fn();
    render(<ContextSpacesWorkspace onOpenCanvas={onOpenCanvas} />);

    fireEvent.click(screen.getByRole("button", { name: "open-directives" }));
    expect(await screen.findByText("directives-surface")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "focus-node" }));
    await waitFor(() => {
      expect(onOpenCanvas).toHaveBeenCalledWith(SPACE, "node-7");
    });
    expect(await screen.findByRole("button", { name: "open-directives" })).toBeInTheDocument();
  });

  it("forwards normal dashboard and directives canvas navigation without focus", async () => {
    const onOpenCanvas = vi.fn();
    render(<ContextSpacesWorkspace onOpenCanvas={onOpenCanvas} />);

    fireEvent.click(screen.getByRole("button", { name: "open-canvas" }));
    expect(onOpenCanvas).toHaveBeenLastCalledWith(SPACE);

    fireEvent.click(screen.getByRole("button", { name: "open-directives" }));
    expect(await screen.findByText("directives-surface")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "open-graph" }));

    await waitFor(() => {
      expect(onOpenCanvas).toHaveBeenLastCalledWith(SPACE, undefined);
    });
  });
});
