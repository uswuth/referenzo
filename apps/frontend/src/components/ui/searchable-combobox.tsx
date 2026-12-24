import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";
import { useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  meta?: string;
  id?: number;
}

export interface SearchableComboboxProps {
  id?: string;
  value: string;
  displayValue?: string;
  placeholder: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  options: ComboboxOption[];
  searchValue: string;
  onSearchChange: (q: string) => void;
  onSelect: (option: ComboboxOption | null) => void;
  isLoading?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
  ariaLabel?: string;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Reusable server-side searchable combobox built on shadcn Popover + Command.
 * Respects Referenzo density tokens (Mira/Lyra) and never filters client-side so
 * large datasets (states, cities) stay bounded by server search.
 */
export function SearchableCombobox({
  id,
  value,
  displayValue,
  placeholder,
  searchPlaceholder = "Type to search…",
  emptyMessage = "No matches found.",
  options,
  searchValue,
  onSearchChange,
  onSelect,
  isLoading = false,
  disabled = false,
  allowClear = true,
  className,
  ariaLabel,
  onOpenChange,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);

  const selectedLabel =
    displayValue || options.find((opt) => opt.value === value)?.label || value;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (disabled) return;
        setOpen(next);
        onOpenChange?.(next);
        if (!next && searchValue) {
          onSearchChange("");
        }
      }}
    >
      <div className={cn("relative flex w-full items-center", className)}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-label={ariaLabel ?? placeholder}
            disabled={disabled}
            className={cn(
              "flex h-[var(--rfz-control-height)] w-full select-none caret-transparent items-center justify-between gap-2 rounded-[var(--rfz-radius-control)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] px-3 text-left text-xs transition-colors outline-none",
              "hover:border-[var(--rfz-border-strong)] focus-visible:border-[var(--rfz-border-focus)] focus-visible:ring-2 focus-visible:ring-[var(--rfz-focus-ring)]",
              "disabled:cursor-not-allowed disabled:opacity-50",
              allowClear && value ? "pr-14" : "pr-8",
            )}
          >
            <span
              className={cn(
                "truncate",
                value ? "text-[var(--rfz-fg)]" : "text-[var(--rfz-fg-subtle)]",
              )}
            >
              {value ? selectedLabel : placeholder}
            </span>
          </button>
        </PopoverTrigger>

        <div className="pointer-events-none absolute right-2 flex items-center gap-1">
          {allowClear && value && !disabled ? (
            <button
              type="button"
              aria-label={`Clear ${ariaLabel ?? placeholder}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(null);
                onSearchChange("");
                setOpen(false);
              }}
              className="pointer-events-auto rounded-[var(--rfz-radius-sm)] p-0.5 text-[var(--rfz-fg-subtle)] transition-colors hover:bg-[var(--rfz-surface-elevated)] hover:text-[var(--rfz-fg)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <ChevronsUpDown className="h-3.5 w-3.5 text-[var(--rfz-fg-subtle)]" />
        </div>
      </div>

      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[220px] overflow-hidden p-0"
      >
        <Command shouldFilter={false} className="rounded-none border-0 bg-transparent shadow-none">
          <CommandInput
            value={searchValue}
            onValueChange={onSearchChange}
            placeholder={searchPlaceholder}
          />
          <CommandList>
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-[var(--rfz-fg-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                Searching…
              </div>
            ) : (
              <>
                <CommandEmpty>{emptyMessage}</CommandEmpty>
                {options.map((opt) => {
                  const selected = opt.value === value;
                  return (
                    <CommandItem
                      key={opt.value}
                      value={opt.value}
                      onSelect={() => {
                        onSelect(opt);
                        onSearchChange("");
                        setOpen(false);
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {opt.meta ? (
                          <span className="shrink-0 font-mono text-[11px] text-[var(--rfz-fg-subtle)]">
                            {opt.meta}
                          </span>
                        ) : null}
                        <span className="truncate">{opt.label}</span>
                        {opt.sublabel ? (
                          <span className="truncate text-[11px] text-[var(--rfz-fg-subtle)]">
                            {opt.sublabel}
                          </span>
                        ) : null}
                      </span>
                      <Check
                        className={cn(
                          "ml-2 h-3.5 w-3.5 shrink-0 text-[var(--rfz-primary)]",
                          selected ? "opacity-100" : "opacity-0",
                        )}
                      />
                    </CommandItem>
                  );
                })}
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
