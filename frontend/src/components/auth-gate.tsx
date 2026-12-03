"use client";

import type { ReactNode } from "react";
import { useSession } from "@/lib/session";
import { Redirect } from "./redirect";

/** Renders its children only for a signed-in user and sends everyone else to the login page. */
export function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session === null) return <Redirect to="/login/" />;
  if (session === undefined) return null;
  return children;
}
