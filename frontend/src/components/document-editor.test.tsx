// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadDocuments } from "@/lib/documents/load";
import { DocumentEditor } from "./document-editor";
import { stubApi } from "./test-api";

const search = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => search.params }));

const { documents, terms } = loadDocuments();

beforeEach(() => {
  search.params = new URLSearchParams();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("opens a new draft without an id", () => {
  const calls = stubApi({});
  render(<DocumentEditor documents={documents} terms={terms} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Draft a legal document");
  expect(calls).toEqual([]);
});

test("reopens the draft the id names", async () => {
  search.params = new URLSearchParams("id=7");
  stubApi({
    "GET /api/documents/7": () =>
      Response.json({
        id: 7,
        documentType: "pilot",
        answers: { party1Company: "Acme Inc" },
        messages: [],
        createdOn: "2026-12-01",
        updatedAt: "2026-12-01T10:00:00Z",
      }),
  });
  render(<DocumentEditor documents={documents} terms={terms} />);
  expect(screen.getByRole("status").textContent).toBe("Opening your document…");
  expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("Draft a Pilot Agreement");
  expect(screen.getByText("Acme Inc")).toBeTruthy();
});

test("says when the draft cannot be found and links back to the list", async () => {
  search.params = new URLSearchParams("id=8");
  stubApi({});
  render(<DocumentEditor documents={documents} terms={terms} />);
  expect((await screen.findByRole("alert")).textContent).toContain("Not found");
  expect(screen.getByRole("link", { name: "Back to your documents" })).toBeTruthy();
});

test("does not ask the server about an id that is not a number", () => {
  search.params = new URLSearchParams("id=abc");
  const calls = stubApi({});
  render(<DocumentEditor documents={documents} terms={terms} />);
  expect(screen.getByRole("alert").textContent).toContain("does not exist");
  expect(calls).toEqual([]);
});
