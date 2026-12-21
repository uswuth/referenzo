import { cva, type VariantProps } from "class-variance-authority";
import { Slider as SliderPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const sliderRootVariants = cva(
  "group/slider rfz-slider-track relative isolate flex w-full touch-none select-none items-center overflow-hidden rounded-[var(--rfz-slider-radius)] px-[var(--rfz-slider-inset)] transition-[border-radius,height,background-color] duration-[var(--rfz-duration-layout)] ease-[var(--rfz-ease-standard)] has-[[data-disabled]]:cursor-not-allowed has-[[data-disabled]]:opacity-50",
  {
    variants: {
      size: {
        sm: "h-[calc(var(--rfz-slider-height)-0.5rem)] [--rfz-slider-track-h:calc(var(--rfz-slider-height)-0.5rem)]",
        default: "h-[var(--rfz-slider-height)] [--rfz-slider-track-h:var(--rfz-slider-height)]",
        lg: "h-[calc(var(--rfz-slider-height)+0.5rem)] [--rfz-slider-track-h:calc(var(--rfz-slider-height)+0.5rem)]",
      },
      variant: {
        default: "[--rfz-slider-active-fill:var(--rfz-slider-fill)]",
        accent: "[--rfz-slider-active-fill:var(--rfz-primary)]",
      },
    },
    defaultVariants: {
      size: "default",
      variant: "default",
    },
  },
);

const sliderThumbVariants = cva(
  "rfz-slider-thumb block cursor-grab rounded-[var(--rfz-slider-thumb-radius)] outline-none transition-[transform,box-shadow,border-radius,height,width] duration-[var(--rfz-duration-fast)] ease-[var(--rfz-ease-standard)] focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--rfz-slider-track)] active:scale-[0.97] active:cursor-grabbing disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      size: {
        sm: "h-[calc(var(--rfz-slider-height)-0.5rem-var(--rfz-slider-inset)*2)] w-[calc(var(--rfz-slider-thumb-w)-0.375rem)]",
        default: "h-[calc(var(--rfz-slider-height)-var(--rfz-slider-inset)*2)] w-[var(--rfz-slider-thumb-w)]",
        lg: "h-[calc(var(--rfz-slider-height)+0.5rem-var(--rfz-slider-inset)*2)] w-[calc(var(--rfz-slider-thumb-w)+0.25rem)]",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);

export type SliderProps = ComponentProps<typeof SliderPrimitive.Root> &
  VariantProps<typeof sliderRootVariants> & {
    showTicks?: boolean;
  };

export function Slider({
  className,
  size,
  variant,
  min = 0,
  max = 100,
  step = 1,
  showTicks,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: SliderProps) {
  const span = max - min;
  const intervalCount = step > 0 && span > 0 ? Math.floor(span / step) : 0;
  const isStepped = step > 1 && intervalCount >= 2 && intervalCount <= 20;
  const shouldShowTicks = showTicks ?? isStepped;
  const tickStops =
    shouldShowTicks && intervalCount >= 2 && intervalCount <= 20
      ? Array.from({ length: intervalCount + 1 }, (_, i) => ((i * step) / span) * 100)
      : [];

  return (
    <div className={cn(sliderRootVariants({ size, variant }), className)}>
      <SliderPrimitive.Root
        data-slot="slider"
        data-stepped={isStepped ? "true" : undefined}
        min={min}
        max={max}
        step={step}
        className="relative flex h-full w-full touch-none select-none items-center"
        {...props}
      >
        <SliderPrimitive.Track data-slot="slider-track" className="relative h-full w-full grow">
          <SliderPrimitive.Range data-slot="slider-range" className="sr-only" />
        </SliderPrimitive.Track>

        {tickStops.length > 0 && (
          <span
            data-slot="slider-ticks"
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-[calc(var(--rfz-slider-thumb-w)/2)] right-[calc(var(--rfz-slider-thumb-w)/2)] z-[1]"
          >
            {tickStops.map((percent) => (
              <span
                key={percent}
                className="rfz-slider-tick absolute top-1/2"
                style={{ left: `${percent}%` }}
              />
            ))}
          </span>
        )}

        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className={cn(sliderThumbVariants({ size }), "relative z-[2]")}
        />
      </SliderPrimitive.Root>
    </div>
  );
}
