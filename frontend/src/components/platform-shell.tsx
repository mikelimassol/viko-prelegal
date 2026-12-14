"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { flushPendingSaves } from "@/lib/documents/autosave";
import { signOut, useSession } from "@/lib/session";

type Props = {
  children: ReactNode;
  /** The editor fills the viewport and scrolls its panes; other pages scroll as a whole. */
  fill?: boolean;
};

/** Header with navigation and the signed-in user, above the page. */
export function PlatformShell({ children, fill = false }: Props) {
  const session = useSession();
  const router = useRouter();

  async function handleSignOut() {
    // The editor's last changes need the session, so they go first.
    await flushPendingSaves();
    await signOut().catch(() => {});
    router.replace("/login/");
  }

  return (
    <div className={`flex min-h-dvh flex-col ${fill ? "lg:h-dvh" : ""}`}>
      <header className="flex shrink-0 items-center justify-between gap-4 border-b-4 border-brand-yellow bg-brand-navy px-6 py-3 text-white sm:px-10">
        <nav aria-label="Main" className="flex items-center gap-6">
          <Link href="/documents/" className="text-lg font-semibold tracking-tight">
            Prelegal
          </Link>
          <Link href="/documents/" className="text-sm text-white/80 hover:text-white">
            Documents
          </Link>
          <Link href="/platform/" className="text-sm text-white/80 hover:text-white">
            New document
          </Link>
        </nav>
        <div className="flex min-w-0 items-center gap-4 text-sm">
          {session && (
            <span className="hidden min-w-0 truncate sm:block" title={session.email}>
              {session.name}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="rounded-md border border-white/40 px-3 py-1.5 font-semibold hover:bg-white/10"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className={fill ? "lg:min-h-0 lg:flex-1" : "flex-1"}>{children}</div>
    </div>
  );
}
