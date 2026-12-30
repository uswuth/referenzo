import type { Meta, StoryObj } from "@storybook/react-vite";

const sampleRows = Array.from({ length: 24 }, (_, i) => ({
  id: i + 1,
  label: `Context node ${String(i + 1).padStart(2, "0")}`,
  detail: "Inherited constraints, references, and visual tokens synced via MCP.",
}));

function ScrollbarSpecimen({
  className = "",
  orientation = "vertical",
  label = "Scrollable context nodes",
}: {
  className?: string;
  orientation?: "vertical" | "horizontal" | "both";
  label?: string;
}) {
  if (orientation === "horizontal") {
    return (
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className={`max-w-md overflow-x-auto overflow-y-hidden rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${className}`}
      >
        <div className="flex w-max gap-3">
          {sampleRows.slice(0, 12).map((row) => (
            <div
              key={row.id}
              className="w-44 shrink-0 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3"
            >
              <div className="text-xs font-medium text-[var(--md-sys-color-on-surface)]">
                {row.label}
              </div>
              <div className="mt-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                {row.detail}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (orientation === "both") {
    return (
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className={`h-64 max-w-md overflow-auto rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${className}`}
      >
        <div className="w-[720px] space-y-2">
          {sampleRows.map((row) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-6 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-xs"
            >
              <span className="shrink-0 font-medium text-[var(--md-sys-color-on-surface)]">
                {row.label}
              </span>
              <span className="text-[var(--md-sys-color-on-surface-variant)]">{row.detail}</span>
              <span className="shrink-0 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                ref_node_{String(row.id).padStart(3, "0")}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={`h-64 max-w-sm overflow-y-auto rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${className}`}
    >
      <div className="space-y-2">
        {sampleRows.map((row) => (
          <div
            key={row.id}
            className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-3 py-2"
          >
            <div className="text-xs font-medium text-[var(--md-sys-color-on-surface)]">
              {row.label}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {row.detail}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const meta = {
  title: "UI/Scrollbar",
  component: ScrollbarSpecimen,
  args: {
    orientation: "vertical",
  },
  argTypes: {
    orientation: {
      control: "inline-radio",
      options: ["vertical", "horizontal", "both"],
    },
  },
} satisfies Meta<typeof ScrollbarSpecimen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Vertical: Story = {};

export const Horizontal: Story = {
  args: {
    orientation: "horizontal",
  },
};

export const BothAxes: Story = {
  args: {
    orientation: "both",
  },
};

export const Nested: Story = {
  render: () => (
    <div className="grid max-w-3xl gap-4 md:grid-cols-2">
      <div
        role="region"
        aria-label="Outer scrollable panel"
        tabIndex={0}
        className="h-72 overflow-y-auto rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
      >
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
          Outer panel
        </div>
        <div className="space-y-3">
          <ScrollbarSpecimen className="h-44 max-w-none" label="Nested context nodes 1" />
          <ScrollbarSpecimen className="h-44 max-w-none" label="Nested context nodes 2" />
        </div>
      </div>
      <div
        role="region"
        aria-label="Code and textarea panel"
        tabIndex={0}
        className="h-72 overflow-y-auto rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
      >
        <label
          htmlFor="scrollbar-textarea-specimen"
          className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
        >
          Code &amp; textarea
        </label>
        <textarea
          id="scrollbar-textarea-specimen"
          readOnly
          className="h-28 w-full resize-y rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] p-2 font-mono text-xs text-[var(--md-sys-color-on-surface)] outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          defaultValue={sampleRows.map((r) => `${r.label}: ${r.detail}`).join("\n")}
        />
        <pre
          tabIndex={0}
          aria-label="Scrollable code specimen"
          className="mt-3 h-28 overflow-auto rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] p-2 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
        >
          {sampleRows
            .map((r) => `const node_${String(r.id).padStart(2, "0")} = "${r.label} — ${r.detail}";`)
            .join("\n")}
        </pre>
      </div>
    </div>
  ),
};
