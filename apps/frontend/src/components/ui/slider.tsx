import { Slider as SliderPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Slider({ className, ...props }: ComponentProps<typeof SliderPrimitive.Root>) {
  return (
    <SliderPrimitive.Root
      className={cn(
        "group/slider relative flex h-[var(--rfz-slider-height)] w-full touch-none select-none items-center data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        className={cn(
          "rfz-slider-track relative h-full w-full grow overflow-hidden rounded-[var(--rfz-slider-radius)] border border-[var(--rfz-slider-border)] shadow-[var(--rfz-shadow-sm)] transition-[border-radius,height,background-color] duration-[var(--rfz-duration-layout)] ease-[var(--rfz-ease-standard)]",
        )}
      >
        <SliderPrimitive.Range
          className={cn(
            "absolute h-full rounded-[var(--rfz-slider-radius)] bg-[var(--rfz-slider-fill)] transition-[border-radius] duration-[var(--rfz-duration-layout)] ease-[var(--rfz-ease-standard)]",
          )}
        />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        className={cn(
          "flex h-[var(--rfz-slider-height)] w-5 cursor-grab items-center justify-center rounded-[var(--rfz-slider-radius)] outline-none transition-transform duration-[var(--rfz-duration-fast)] ease-[var(--rfz-ease-standard)] focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--rfz-surface-app)] active:cursor-grabbing disabled:pointer-events-none disabled:opacity-50",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "block h-[56%] w-[3px] rounded-[var(--rfz-radius-pill)] bg-[var(--rfz-slider-indicator)] shadow-[var(--rfz-shadow-sm)] transition-transform duration-[var(--rfz-duration-fast)] ease-[var(--rfz-ease-standard)] group-hover/slider:scale-y-105 group-active/slider:scale-y-95",
          )}
        />
      </SliderPrimitive.Thumb>
    </SliderPrimitive.Root>
  );
}
