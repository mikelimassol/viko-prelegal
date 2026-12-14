/** Button looks shared by every screen; links styled as buttons use them too. */
const base =
  "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const variants = {
  /** Submits a form: sign in, send, download. */
  submit: "bg-brand-purple text-white hover:bg-brand-purple-dark",
  /** The main action of a page that is not a form submission. */
  primary: "bg-brand-blue text-white hover:bg-brand-blue-dark",
  /** Secondary actions next to a primary one. */
  secondary: "border border-line bg-white text-brand-navy hover:border-brand-blue hover:text-brand-blue",
  /** Actions that delete something. */
  danger: "border border-line bg-white text-error hover:border-error",
  /** Quiet actions in a toolbar or header. */
  ghost: "text-brand-navy hover:bg-brand-navy/5",
};

export function buttonClass(variant: keyof typeof variants, extra = "") {
  return `${base} ${variants[variant]} ${extra}`.trim();
}
