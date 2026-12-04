import { afterEach, expect, test, vi } from "vitest";
import { ApiError, api } from "./api";

afterEach(() => vi.unstubAllGlobals());

test("sends JSON with the session cookie and returns the parsed body", async () => {
  const fetch = vi.fn(async () => Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetch);
  expect(await api("/api/thing", { method: "POST", json: { a: 1 } })).toEqual({ ok: true });
  expect(fetch).toHaveBeenCalledWith("/api/thing", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: '{"a":1}',
  });
});

test("returns nothing for 204", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  expect(await api("/api/thing", { method: "DELETE" })).toBeUndefined();
});

test("throws the server's message with the status", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ detail: "Email taken" }, { status: 409 })));
  await expect(api("/api/thing")).rejects.toEqual(new ApiError("Email taken", 409));
});

test("throws a generic message when the server gives none", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("oops", { status: 500 })));
  await expect(api("/api/thing")).rejects.toMatchObject({ status: 500, message: "Something went wrong. Try again." });
});

test("reports an unreachable server as status 0", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
  await expect(api("/api/thing")).rejects.toMatchObject({ status: 0 });
});
