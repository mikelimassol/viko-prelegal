import { useMemo, useSyncExternalStore } from "react";

// Placeholder sign-in until real authentication exists: the signed-in email lives in
// sessionStorage, so it lasts for the browser tab and nothing is checked.
const KEY = "prelegal.session";

export type Session = { email: string };

const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function parseSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null && "email" in value && typeof value.email === "string") {
      return { email: value.email };
    }
  } catch {
    // Treat unreadable storage as signed out.
  }
  return null;
}

export function getSession(): Session | null {
  return parseSession(sessionStorage.getItem(KEY));
}

export function signIn(email: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ email } satisfies Session));
  notify();
}

export function signOut() {
  sessionStorage.removeItem(KEY);
  notify();
}

/**
 * The current session, or `undefined` while it is unknown (prerendering and the first
 * client render), so prerendered HTML and hydration always match.
 */
export function useSession(): Session | null | undefined {
  const raw = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(KEY),
    () => undefined,
  );
  return useMemo(() => (raw === undefined ? undefined : parseSession(raw)), [raw]);
}
