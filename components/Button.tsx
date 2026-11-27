import Spinner from "./Spinner";

type Variant = "primary" | "secondary" | "muted";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "border-ink bg-plum text-white shadow-[3px_3px_0_0_var(--color-ink)] hover:bg-[#4b3d68]",
  secondary: "border-ink bg-white text-ink shadow-[3px_3px_0_0_var(--color-ink)] hover:bg-panel",
  muted: "border-zinc-300 bg-zinc-200 text-zinc-500 shadow-[3px_3px_0_0_#d4d4d8] hover:text-zinc-700",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 px-4 text-[15px]",
  md: "h-10 px-6 text-[17px]",
  lg: "h-12 px-8 text-lg",
};

// Shared look for buttons and button-styled links. On press the button sinks into its shadow, so a click is visible.
export function btn(variant: Variant = "primary", size: Size = "md") {
  return `inline-flex shrink-0 select-none items-center justify-center gap-2.5 border-[3px] font-display font-bold whitespace-nowrap transition-[translate,box-shadow,background-color,color] duration-200 ease-out active:translate-x-[3px] active:translate-y-[3px] active:scale-100 active:shadow-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-plum disabled:cursor-not-allowed disabled:not-aria-busy:opacity-60 disabled:shadow-none aria-busy:cursor-progress ${VARIANTS[variant]} ${SIZES[size]}`;
}

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; busy?: boolean };

// busy: disables the button and shows a spinner next to the label (pass the "…ing" label as children).
export default function Button({ variant, size, busy = false, disabled, className = "", children, ...rest }: Props) {
  return (
    <button {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={`${btn(variant, size)} ${className}`}>
      {busy && <Spinner />}
      {children}
    </button>
  );
}
