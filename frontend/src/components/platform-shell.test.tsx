// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getSession, signIn } from "@/lib/session";
import { PlatformShell } from "./platform-shell";
import { router } from "./test-router";

vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  router.replace.mockReset();
  signIn("ada@example.com");
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

test("shows the signed-in email above the page", () => {
  render(<PlatformShell>page content</PlatformShell>);
  expect(screen.getByRole("banner").textContent).toContain("ada@example.com");
  expect(screen.getByText("page content")).toBeTruthy();
});

test("signing out clears the session and returns to the login page", async () => {
  const user = userEvent.setup();
  render(<PlatformShell>page content</PlatformShell>);
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  expect(getSession()).toBeNull();
  expect(router.replace).toHaveBeenCalledWith("/login/");
});
