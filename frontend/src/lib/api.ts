/** Empty in the exported build, which FastAPI serves from the same origin as the API. */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

/** A failed API call: `status` is 0 when the server could not be reached. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const unauthorizedListeners = new Set<() => void>();

/** Called whenever the API answers 401, which means the session has ended. */
export function onUnauthorized(listener: () => void) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

type Options = RequestInit & {
  /** Sent as the JSON body. */
  json?: unknown;
  /** Leave a 401 to the caller instead of signing the user out everywhere. */
  quiet401?: boolean;
};

/**
 * Calls the API with the session cookie and JSON, and returns the parsed body (or
 * undefined for 204). Throws `ApiError` with the server's `detail` when it has one.
 */
export async function api<T>(path: string, init: Options = {}): Promise<T> {
  const { json, headers, quiet401 = false, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      // "include" so the cookie also goes to the API from the dev server on another port.
      credentials: "include",
      headers: json === undefined ? headers : { "Content-Type": "application/json", ...headers },
      body: json === undefined ? rest.body : JSON.stringify(json),
    });
  } catch {
    throw new ApiError("The server could not be reached. Check your connection and try again.", 0);
  }

  if (response.status === 401 && !quiet401) unauthorizedListeners.forEach((listener) => listener());
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = typeof body?.detail === "string" ? body.detail : "Something went wrong. Try again.";
    throw new ApiError(detail, response.status);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
