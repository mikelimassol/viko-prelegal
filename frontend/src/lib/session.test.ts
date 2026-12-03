// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { getSession, parseSession, signIn, signOut, useSession } from "./session";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

test("is signed out until someone signs in", () => {
  expect(getSession()).toBeNull();
  signIn("ada@example.com");
  expect(getSession()).toEqual({ email: "ada@example.com" });
});

test("signing out forgets the user", () => {
  signIn("ada@example.com");
  signOut();
  expect(getSession()).toBeNull();
});

test.each([["not json"], ["{}"], ['{"email": 42}'], ["null"]])("treats %s in storage as signed out", (raw) => {
  expect(parseSession(raw)).toBeNull();
});

test("useSession follows sign in and sign out", () => {
  const { result } = renderHook(() => useSession());
  expect(result.current).toBeNull();
  act(() => signIn("ada@example.com"));
  expect(result.current).toEqual({ email: "ada@example.com" });
  act(() => signOut());
  expect(result.current).toBeNull();
});
