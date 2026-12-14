import { DISCLAIMER, DISCLAIMER_TITLE } from "@/lib/documents/disclaimer";

/** The legal-review notice, as a quiet aside in the app's own pages. */
export function Disclaimer({ className = "" }: { className?: string }) {
  return (
    <aside aria-label="Legal notice" className={`border-l-4 border-brand-yellow bg-white px-4 py-3 text-sm text-muted ${className}`}>
      <strong className="font-semibold text-brand-navy">{DISCLAIMER_TITLE}.</strong> {DISCLAIMER}
    </aside>
  );
}
