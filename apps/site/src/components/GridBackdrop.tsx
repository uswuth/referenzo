type GridBackdropProps = {
  className?: string;
  variant?: "paper" | "ink";
  dense?: boolean;
  label?: string;
};

export function GridBackdrop({ className = "", variant = "paper", dense = false, label }: GridBackdropProps) {
  return (
    <div
      className={`grid-backdrop grid-backdrop--${variant}${dense ? " is-dense" : ""} ${className}`.trim()}
      aria-hidden="true"
    >
      <span className="grid-backdrop__major grid-backdrop__major--v" />
      <span className="grid-backdrop__major grid-backdrop__major--h" />
      <span className="grid-backdrop__coord grid-backdrop__coord--tl">A / 01</span>
      <span className="grid-backdrop__coord grid-backdrop__coord--br">R / 001</span>
      {label ? <span className="grid-backdrop__label">{label}</span> : null}
    </div>
  );
}
