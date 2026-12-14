// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetSession } from "@/lib/session";
import { AuthForm } from "./auth-form";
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

test("signs in and opens the document list", async () => {
  const calls = stubApi({ "POST /api/auth/sign-in": signedIn });
  const user = userEvent.setup();
  render(<AuthForm mode="sign-in" />);
  await user.type(screen.getByLabelText("Email"), "  ada@example.com ");
  await user.type(screen.getByLabelText("Password"), "secret password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/documents/"));
  expect(calls[0].body).toEqual({ email: "ada@example.com", password: "secret password" });
});

test("shows the server's reason when sign-in fails", async () => {
  stubApi({
    "POST /api/auth/sign-in": () => Response.json({ detail: "The email or password is not right." }, { status: 401 }),
  });
  const user = userEvent.setup();
  render(<AuthForm mode="sign-in" />);
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(screen.getByLabelText("Password"), "wrong");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect((await screen.findByRole("alert")).textContent).toBe("The email or password is not right.");
  expect(router.replace).not.toHaveBeenCalled();
});

test("asks for both fields before signing in", async () => {
  const calls = stubApi({ "GET /api/auth/me": signedOut });
  const user = userEvent.setup();
  render(<AuthForm mode="sign-in" />);
  await user.type(screen.getByLabelText("Email"), "   ");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(screen.getByText("Enter your email")).toBeTruthy();
  expect(screen.getByText("Enter your password")).toBeTruthy();
  expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
  expect(calls).toEqual([]);
});

test("checks the sign-up details before creating the account", async () => {
  const calls = stubApi({});
  const user = userEvent.setup();
  render(<AuthForm mode="sign-up" />);
  await user.type(screen.getByLabelText("Email"), "ada");
  await user.type(screen.getByLabelText("Password"), "short");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByText("Enter your name")).toBeTruthy();
  expect(screen.getByText("Enter an email like name@company.com")).toBeTruthy();
  expect(screen.getByText("Use at least 8 characters")).toBeTruthy();
  expect(calls).toEqual([]);
});

test("creates an account and opens the document list", async () => {
  const calls = stubApi({ "POST /api/auth/sign-up": () => Response.json({ id: 1 }, { status: 201 }) });
  const user = userEvent.setup();
  render(<AuthForm mode="sign-up" />);
  await user.type(screen.getByLabelText("Your name"), "Ada Lovelace");
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(screen.getByLabelText("Password"), "long enough");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/documents/"));
  expect(calls[0].body).toEqual({ name: "Ada Lovelace", email: "ada@example.com", password: "long enough" });
});

test("links between signing in and signing up", () => {
  render(<AuthForm mode="sign-in" />);
  expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toMatch(/^\/signup\/?$/);
  cleanup();
  render(<AuthForm mode="sign-up" />);
  expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toMatch(/^\/login\/?$/);
});
