import { vi } from "vitest";

type Route = (init: RequestInit) => Response | Promise<Response>;

/**
 * Stubs `fetch` with handlers by "METHOD /path" and records each call. Unrouted calls
 * answer 404, so a test notices requests it did not expect.
 */
export function stubApi(routes: Record<string, Route>) {
  const calls: { key: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const key = `${init.method ?? "GET"} ${url}`;
      calls.push({ key, body: init.body ? JSON.parse(String(init.body)) : undefined });
      return routes[key] ? routes[key](init) : Response.json({ detail: "Not found" }, { status: 404 });
    }),
  );
  return calls;
}

export const ADA = { id: 1, name: "Ada Lovelace", email: "ada@example.com" };

export const signedIn = () => Response.json(ADA);
export const signedOut = () => Response.json({ detail: "Sign in to continue." }, { status: 401 });
