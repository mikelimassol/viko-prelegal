// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ADA, signedIn, signedOut, stubApi } from "@/components/test-api";
import { api } from "./api";
import { resetSession, signIn, signOut, signUp, useSession } from "./session";

beforeEach(() => resetSession());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("is unknown until the server says who is signed in", async () => {
  stubApi({ "GET /api/auth/me": signedIn });
  const { result } = renderHook(() => useSession());
  expect(result.current).toBeUndefined();
  await waitFor(() => expect(result.current).toEqual(ADA));
});

test("is signed out when the server has no session", async () => {
  stubApi({ "GET /api/auth/me": signedOut });
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current).toBeNull());
});

test("signing in, up and out update every user of the session", async () => {
  const calls = stubApi({
    "GET /api/auth/me": signedOut,
    "POST /api/auth/sign-in": signedIn,
    "POST /api/auth/sign-up": signedIn,
    "POST /api/auth/sign-out": () => new Response(null, { status: 204 }),
  });
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current).toBeNull());

  await act(() => signIn("ada@example.com", "secret password"));
  expect(result.current).toEqual(ADA);
  expect(calls.at(-1)).toEqual({
    key: "POST /api/auth/sign-in",
    body: { email: "ada@example.com", password: "secret password" },
  });
  await act(() => signOut());
  expect(result.current).toBeNull();
  await act(() => signUp("Ada Lovelace", "ada@example.com", "secret password"));
  expect(result.current).toEqual(ADA);
});

test("a check that answers after signing in does not sign the user out", async () => {
  let answerCheck: (response: Response) => void = () => {};
  stubApi({
    "GET /api/auth/me": () => new Promise((resolve) => (answerCheck = resolve)),
    "POST /api/auth/sign-in": signedIn,
  });
  const { result } = renderHook(() => useSession());
  await act(() => signIn("ada@example.com", "secret password"));
  await act(async () => answerCheck(signedOut()));
  expect(result.current).toEqual(ADA);
});

test("any 401 from the API signs the user out", async () => {
  stubApi({ "GET /api/auth/me": signedIn, "GET /api/documents": signedOut });
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current).toEqual(ADA));
  await act(() => api("/api/documents").catch(() => {}));
  expect(result.current).toBeNull();
});
