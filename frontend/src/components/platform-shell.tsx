"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { signOut, useSession } from "@/lib/session";

/** Header with the signed-in user above a page that fills the rest of the viewport. */
export function PlatformShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();

  function handleSignOut() {
    signOut();
    router.replace("/login/");
  }

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b-4 border-brand-yellow bg-brand-navy px-6 py-3 text-white sm:px-10">
        <span className="text-lg font-semibold tracking-tight">Prelegal</span>
        <div className="flex items-center gap-4 text-sm">
          {session && <span className="truncate">{session.email}</span>}
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded border border-white/40 px-3 py-1.5 font-semibold hover:bg-white/10"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="lg:min-h-0 lg:flex-1">{children}</div>
    </div>
  );
}
