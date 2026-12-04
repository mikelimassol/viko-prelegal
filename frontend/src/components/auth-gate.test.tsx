// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetSession } from "@/lib/session";
import { AuthGate } from "./auth-gate";
import { signedIn, signedOut, stubApi } from "./test-api";
import { router } from "./test-router";

vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  router.replace.mockReset();
  resetSession();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("shows the page to a signed-in user", async () => {
  stubApi({ "GET /api/auth/me": signedIn });
  render(<AuthGate>secret page</AuthGate>);
  expect(await screen.findByText("secret page")).toBeTruthy();
  expect(router.replace).not.toHaveBeenCalled();
});

test("sends a signed-out visitor to the login page", async () => {
  stubApi({ "GET /api/auth/me": signedOut });
  render(<AuthGate>secret page</AuthGate>);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login/"));
  expect(screen.queryByText("secret page")).toBeNull();
});

test("prerenders nothing, so hydration matches whoever opens the page", () => {
  expect(renderToString(<AuthGate>secret page</AuthGate>)).toBe("");
});
