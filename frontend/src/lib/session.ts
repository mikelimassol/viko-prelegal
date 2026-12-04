import { useEffect, useSyncExternalStore } from "react";
import { api, onUnauthorized } from "./api";

export type Account = { id: number; name: string; email: string };

/** `undefined` while unknown (before the first check), `null` when signed out. */
type State = Account | null | undefined;

let state: State;
let checking: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}

// Any 401 from the API means the session ended, for example after it expired.
onUnauthorized(() => set(null));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Asks the server who is signed in, once per page load. */
export function checkSession(): Promise<void> {
  // An answer that arrives after a sign-in or sign-out is out of date, so it only
  // counts while nothing is known yet; quiet401 keeps it from signing anyone out.
  const settle = (next: State) => {
    if (state === undefined) set(next);
  };
  checking ??= api<Account>("/api/auth/me", { quiet401: true }).then(settle, () => settle(null));
  return checking;
}

async function authenticate(path: string, json: Record<string, string>): Promise<Account> {
  const account = await api<Account>(path, { method: "POST", json });
  set(account);
  return account;
}

export function signIn(email: string, password: string): Promise<Account> {
  return authenticate("/api/auth/sign-in", { email, password });
}

export function signUp(name: string, email: string, password: string): Promise<Account> {
  return authenticate("/api/auth/sign-up", { name, email, password });
}

export async function signOut(): Promise<void> {
  try {
    await api("/api/auth/sign-out", { method: "POST" });
  } finally {
    set(null);
  }
}

/** For tests: forget what is known, as on a fresh page load. */
export function resetSession() {
  checking = null;
  state = undefined;
}

/**
 * The signed-in account, `null` when signed out, or `undefined` while unknown
 * (prerendering, and until the server answers), so prerendered HTML always matches.
 */
export function useSession(): State {
  useEffect(() => void checkSession(), []);
  return useSyncExternalStore(subscribe, () => state, () => undefined);
}
