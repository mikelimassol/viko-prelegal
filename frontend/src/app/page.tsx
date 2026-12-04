"use client";

import { Redirect } from "@/components/redirect";
import { useSession } from "@/lib/session";

/** Sends visitors to their documents, or to sign in. */
export default function Home() {
  const session = useSession();
  if (session === undefined) return null;
  return <Redirect to={session ? "/documents/" : "/login/"} />;
}
