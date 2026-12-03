// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";
import { router } from "./test-router";

vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => router.replace.mockReset());

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

test("signs in with any email and password and opens the platform", async () => {
  const user = userEvent.setup();
  render(<LoginForm />);
  await user.type(screen.getByLabelText("Email"), "  ada@example.com ");
  await user.type(screen.getByLabelText("Password"), "anything");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(getSession()).toEqual({ email: "ada@example.com" });
  expect(router.replace).toHaveBeenCalledWith("/platform/");
});

test("asks for both fields before signing in", async () => {
  const user = userEvent.setup();
  render(<LoginForm />);
  await user.type(screen.getByLabelText("Email"), "   ");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(screen.getByText("Enter your email")).toBeTruthy();
  expect(screen.getByText("Enter your password")).toBeTruthy();
  expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
  expect(getSession()).toBeNull();
  expect(router.replace).not.toHaveBeenCalled();
});
