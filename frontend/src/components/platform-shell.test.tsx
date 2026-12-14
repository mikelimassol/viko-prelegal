// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetSession } from "@/lib/session";
import { PlatformShell } from "./platform-shell";
import { signedIn, stubApi } from "./test-api";
import { router } from "./test-router";

vi.mock("next/navigation", () => ({ useRouter: () => router }));
const flushPendingSaves = vi.hoisted(() => vi.fn());
vi.mock("@/lib/documents/autosave", () => ({ flushPendingSaves }));

beforeEach(() => {
  router.replace.mockReset();
  resetSession();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("shows the signed-in user and links to the documents", async () => {
  stubApi({ "GET /api/auth/me": signedIn });
  render(<PlatformShell>page content</PlatformShell>);
  await waitFor(() => expect(screen.getByRole("banner").textContent).toContain("Ada Lovelace"));
  const nav = screen.getByRole("navigation", { name: "Main" });
  // Next adds the trailing slash under the app's own config.
  expect(within(nav).getByRole("link", { name: "Documents" }).getAttribute("href")).toMatch(/^\/documents\/?$/);
  expect(within(nav).getByRole("link", { name: "New document" }).getAttribute("href")).toMatch(/^\/platform\/?$/);
  expect(screen.getByText("page content")).toBeTruthy();
});

test("signing out saves open drafts, ends the session and returns to the login page", async () => {
  const order: string[] = [];
  flushPendingSaves.mockImplementation(async () => void order.push("flush"));
  const calls = stubApi({
    "GET /api/auth/me": signedIn,
    "POST /api/auth/sign-out": () => {
      order.push("sign-out");
      return new Response(null, { status: 204 });
    },
  });
  const user = userEvent.setup();
  render(<PlatformShell>page content</PlatformShell>);
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login/"));
  expect(calls.map((call) => call.key)).toContain("POST /api/auth/sign-out");
  // The drafts' last changes still need the session.
  expect(order).toEqual(["flush", "sign-out"]);
});
