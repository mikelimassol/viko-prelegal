// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { signIn } from "@/lib/session";
import { AuthGate } from "./auth-gate";
import { router } from "./test-router";

vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => router.replace.mockReset());

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

test("shows the page to a signed-in user", () => {
  signIn("ada@example.com");
  render(<AuthGate>secret page</AuthGate>);
  expect(screen.getByText("secret page")).toBeTruthy();
  expect(router.replace).not.toHaveBeenCalled();
});

test("sends a signed-out visitor to the login page", () => {
  render(<AuthGate>secret page</AuthGate>);
  expect(screen.queryByText("secret page")).toBeNull();
  expect(router.replace).toHaveBeenCalledWith("/login/");
});

test("prerenders nothing, so hydration matches whoever opens the page", () => {
  signIn("ada@example.com");
  expect(renderToString(<AuthGate>secret page</AuthGate>)).toBe("");
});
