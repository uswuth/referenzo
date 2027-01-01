import { Crown, Search, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import type { ContextNodeDTO } from "@/types/api/contextNodes";
import type { DirectiveDTO } from "@/types/api/directives";

export interface NodeSearchSelectorProps {
  label: string;
  placeholder?: string;
  nodes: ContextNodeDTO[];
  directiveMap?: Map<string, DirectiveDTO>;
  selectedId: string;
  excludeId?: string;
  disabled?: boolean;
  onSelect: (nodeId: string) => void;
}

/**
 * Inline searchable node selector designed for large Context Graphs.
 * Replaces native `<select>` dropdowns with an always-responsive search field
 * and scannable result list so users never have to scroll huge canvases or long menus.
 */
export function NodeSearchSelector({
  label,
  placeholder = "Search nodes by name, type, or directive…",
  nodes,
  directiveMap,
  selectedId,
  excludeId,
  disabled = false,
  onSelect,
}: NodeSearchSelectorProps) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return nodes
      .filter((n) => n.id !== excludeId)
      .filter((n) => {
        if (!needle) return true;
        const directiveName = n.directive_id
          ? (directiveMap?.get(n.directive_id)?.name ?? "")
          : "";
        return `${n.name} ${n.node_type} ${n.slug} ${directiveName}`
          .toLowerCase()
          .includes(needle);
      })
      .slice(0, 24);
  }, [directiveMap, excludeId, nodes, query]);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
      >
        {label}
      </label>

      {selectedNode && !open ? (
        <div className="m3-shape-field flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 ring-1 ring-[var(--md-sys-color-outline-variant)]/70">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setQuery("");
              setOpen(true);
            }}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left disabled:opacity-50"
          >
            {selectedNode.is_master_node ? (
              <Crown
                className="h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-tertiary)]"
                aria-hidden="true"
              />
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                {selectedNode.name}
              </span>
              <span className="block truncate text-[10px] capitalize text-[var(--md-sys-color-on-surface-variant)]">
                {selectedNode.is_master_node ? "Master Node" : selectedNode.node_type}
              </span>
            </span>
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label={`Clear ${label}`}
            onClick={() => {
              onSelect("");
              setQuery("");
              setOpen(true);
            }}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
              aria-hidden="true"
            />
            <input
              id={inputId}
              name={`node-search-${label.toLowerCase().replaceAll(/\s+/g, "-")}`}
              type="search"
              autoComplete="off"
              disabled={disabled}
              value={query}
              placeholder={placeholder}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setOpen(false);
                } else if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault();
                  onSelect(filtered[0].id);
                  setQuery("");
                  setOpen(false);
                }
              }}
              className="m3-shape-field h-9 w-full bg-[var(--md-sys-color-surface-container-high)] pr-3 pl-8.5 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
            />
          </div>

          <div
            role="listbox"
            aria-label={`${label} options`}
            className="m3-shape-card max-h-44 overflow-y-auto bg-[var(--md-sys-color-surface-container)] p-1 ring-1 ring-[var(--md-sys-color-outline-variant)]/50"
          >
            {filtered.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                No matching nodes found.
              </p>
            ) : (
              filtered.map((node) => {
                const isSelected = node.id === selectedId;
                const directiveName = node.directive_id
                  ? directiveMap?.get(node.directive_id)?.name
                  : undefined;
                return (
                  <button
                    key={node.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelect(node.id);
                      setQuery("");
                      setOpen(false);
                    }}
                    className={`m3-shape-nav-item flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                        : "text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-xs font-medium">
                        {node.is_master_node ? (
                          <Crown
                            className="h-3 w-3 shrink-0 text-[var(--md-sys-color-tertiary)]"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="truncate">{node.name}</span>
                      </span>
                      <span className="block truncate text-[10px] opacity-70">
                        {node.is_master_node ? "Master Node" : node.node_type}
                        {directiveName ? ` · ${directiveName}` : ""}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
