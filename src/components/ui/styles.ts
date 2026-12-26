// Classes partagées du design du site public : une seule source pour les cartes, pastilles et boutons.

/** Concatène des classes en ignorant les valeurs vides. */
export const cx = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ");

export const card =
  "bg-card border border-line rounded-2xl transition-all duration-300 hover:border-amber-500/50 hover:shadow-lg hover:shadow-amber-500/5";

/** Pastille d'icône sur fond d'accent léger. */
export const iconBox = "inline-flex items-center justify-center rounded-xl bg-amber-500/10 text-amber-500";

export const chip = "px-3 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400";

type ButtonVariant = "primary" | "outline" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold rounded-xl transition-colors cursor-pointer " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:opacity-60 disabled:cursor-not-allowed";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-amber-500 hover:bg-amber-600 text-white shadow-sm shadow-amber-500/20",
  outline: "border-2 border-amber-500 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10",
  ghost: "text-ink-body hover:bg-surface-muted",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "px-4 py-2 text-sm",
  md: "px-6 py-3",
  lg: "px-8 py-4",
};

export const button = (variant: ButtonVariant = "primary", size: ButtonSize = "md") =>
  cx(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size]);

export const field =
  "w-full bg-field border border-field-line rounded-xl text-ink placeholder:text-ink-muted outline-none transition-colors " +
  "focus-within:border-amber-500 focus:border-amber-500";
