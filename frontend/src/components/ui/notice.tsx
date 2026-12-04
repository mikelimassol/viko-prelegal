import type { ReactNode } from "react";

/** A boxed error message that screen readers announce. */
export function Notice({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div role="alert" className={`rounded-md border border-error/30 bg-error/5 px-4 py-3 text-sm text-error ${className}`}>
      {children}
    </div>
  );
}
