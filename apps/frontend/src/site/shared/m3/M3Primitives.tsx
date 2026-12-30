import { useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from "react";

/* --------------------------------------------------------------------------
   1. Magnetic Pill Button (cursor-tracked radial tint + spring magnetic pull)
   -------------------------------------------------------------------------- */
interface MagneticPillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "tonal" | "tertiary" | "outlined";
  magneticStrength?: number;
  children: ReactNode;
}

export function MagneticPillButton({
  variant = "primary",
  magneticStrength = 0.24,
  className = "",
  onPointerMove,
  onPointerLeave,
  children,
  ...rest
}: MagneticPillButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);

  const handleMove = (e: PointerEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const dx = (x - rect.width / 2) * magneticStrength;
      const dy = (y - rect.height / 2) * magneticStrength;
      el.style.setProperty("--mx", `${(x / rect.width) * 100}%`);
      el.style.setProperty("--my", `${(y / rect.height) * 100}%`);
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
    onPointerMove?.(e);
  };

  const handleLeave = (e: PointerEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (el) {
      el.style.transform = "translate3d(0px, 0px, 0)";
    }
    onPointerLeave?.(e);
  };

  return (
    <button
      ref={ref}
      type="button"
      className={`m3-magnetic-btn m3-magnetic-btn--${variant} ${className}`}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      {...rest}
    >
      {children}
    </button>
  );
}

/* --------------------------------------------------------------------------
   2. Connected Button Group (press squeeze pushes neighbors apart)
   -------------------------------------------------------------------------- */
export interface ButtonGroupOption<T extends string> {
  value: T;
  label: string;
}

interface ConnectedButtonGroupProps<T extends string> {
  options: ButtonGroupOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}

export function ConnectedButtonGroup<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = "Options",
}: ConnectedButtonGroupProps<T>) {
  return (
    <div className="m3-btn-group" role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className="m3-btn-group__item"
          data-active={opt.value === value}
          aria-pressed={opt.value === value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------
   3. Rolling Odometer Number
   -------------------------------------------------------------------------- */
interface RollingOdometerProps {
  value: number;
  suffix?: string;
  className?: string;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function RollingOdometer({ value, suffix = "", className = "" }: RollingOdometerProps) {
  const chars = String(Math.max(0, Math.round(value))).split("");

  return (
    <span className={`m3-odometer ${className}`} aria-label={`${value}${suffix}`}>
      {chars.map((char, idx) => {
        const digit = Number.parseInt(char, 10);
        if (Number.isNaN(digit)) {
          return <span key={`sym-${idx}`}>{char}</span>;
        }
        return (
          <span key={`col-${chars.length - idx}`} className="m3-odometer__col" aria-hidden="true">
            <span
              className="m3-odometer__reel"
              style={{ transform: `translateY(-${digit * 10}%)` }}
            >
              {DIGITS.map((d) => (
                <span key={d} className="m3-odometer__digit">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
      {suffix ? <span>{suffix}</span> : null}
    </span>
  );
}

/* --------------------------------------------------------------------------
   4. Thick Expressive Rounded Slider
   -------------------------------------------------------------------------- */
interface ThickExpressiveSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (next: number) => void;
  detents?: number;
  ariaLabel: string;
}

export function ThickExpressiveSlider({
  min,
  max,
  step = 1,
  value,
  onChange,
  detents = 5,
  ariaLabel,
}: ThickExpressiveSliderProps) {
  const [dragging, setDragging] = useState(false);
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div className="m3-slider" data-dragging={dragging}>
      <div className="m3-slider__track">
        <div className="m3-slider__active" style={{ width: `${pct}%` }} />
        <div className="m3-slider__detents">
          {Array.from({ length: detents }).map((_, i) => {
            const dPct = detents > 1 ? (i / (detents - 1)) * 100 : 0;
            return (
              <span
                key={i}
                className="m3-slider__detent"
                data-filled={dPct <= pct}
              />
            );
          })}
        </div>
      </div>
      <div className="m3-slider__thumb" style={{ left: `${pct}%` }} />
      <input
        type="range"
        className="m3-slider__input"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={() => setDragging(true)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onBlur={() => setDragging(false)}
      />
    </div>
  );
}

/* --------------------------------------------------------------------------
   5. Wavy SVG Progress Indicator (scroll or value driven)
   -------------------------------------------------------------------------- */
interface WavyProgressRailProps {
  progress: number; // 0 to 1
  className?: string;
  strokeWidth?: number;
  trackColor?: string;
  activeColor?: string;
}

function buildWavePath(width: number, amplitude: number, frequency: number, yCenter: number) {
  const steps = 80;
  let d = `M 0 ${yCenter}`;
  for (let i = 1; i <= steps; i++) {
    const x = (i / steps) * width;
    const y = yCenter + Math.sin((i / steps) * Math.PI * 2 * frequency) * amplitude;
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

const WAVE_D = buildWavePath(320, 4.5, 9, 10);

export function WavyProgressRail({
  progress,
  className = "",
  strokeWidth = 4,
  trackColor = "var(--md-sys-color-surface-container-highest)",
  activeColor = "var(--md-sys-color-primary)",
}: WavyProgressRailProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <svg
      viewBox="0 0 320 20"
      preserveAspectRatio="none"
      className={`m3-wavy-rail ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <path
        d={WAVE_D}
        fill="none"
        stroke={trackColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        style={{ transition: "stroke 220ms var(--md-sys-spring-effects)" }}
      />
      <path
        d={WAVE_D}
        fill="none"
        stroke={activeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={1 - clamped}
        style={{
          transition:
            "stroke-dashoffset 120ms var(--md-sys-spring-effects), stroke 220ms var(--md-sys-spring-effects)",
        }}
      />
    </svg>
  );
}
