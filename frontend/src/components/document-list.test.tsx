// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { DocumentList } from "./document-list";
import { stubApi } from "./test-api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const names = { "mutual-nda": "Mutual Non-Disclosure Agreement", csa: "Cloud Service Agreement" };

const drafts = [
  {
    id: 2,
    documentType: "csa",
    title: "Cloud Service Agreement: Acme Inc.",
    filled: 3,
    required: 9,
    updatedAt: "2026-12-04T10:00:00Z",
  },
  {
    id: 1,
    documentType: "mutual-nda",
    title: "Mutual Non-Disclosure Agreement",
    filled: 8,
    required: 8,
    updatedAt: "2026-12-01T10:00:00Z",
  },
];

test("lists the drafts with their progress and links to reopen them", async () => {
  stubApi({ "GET /api/documents": () => Response.json(drafts) });
  render(<DocumentList names={names} />);
  const items = within(await screen.findByRole("list", { name: "Documents" })).getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(within(items[0]).getByRole("link", { name: "Cloud Service Agreement: Acme Inc." }).getAttribute("href")).toMatch(
    /^\/platform\/?\?id=2$/,
  );
  expect(items[0].textContent).toContain("3 of 9 details");
  expect(items[1].textContent).toContain("Ready to download");
  expect(screen.getByRole("complementary", { name: "Legal notice" }).textContent).toContain(
    "Draft, subject to legal review",
  );
});

test("invites the user to start when there are no drafts", async () => {
  stubApi({ "GET /api/documents": () => Response.json([]) });
  render(<DocumentList names={names} />);
  expect(await screen.findByText("No documents yet")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Draft your first document" }).getAttribute("href")).toMatch(/^\/platform\/?$/);
});

test("deletes a draft only after the user confirms", async () => {
  const calls = stubApi({
    "GET /api/documents": () => Response.json(drafts),
    "DELETE /api/documents/2": () => new Response(null, { status: 204 }),
  });
  const user = userEvent.setup();
  render(<DocumentList names={names} />);
  await user.click(await screen.findByRole("button", { name: "Delete Cloud Service Agreement: Acme Inc." }));
  await user.click(screen.getByRole("button", { name: "Keep" }));
  expect(calls.map((call) => call.key)).not.toContain("DELETE /api/documents/2");

  await user.click(screen.getByRole("button", { name: "Delete Cloud Service Agreement: Acme Inc." }));
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findAllByRole("listitem")).toHaveLength(1);
  expect(calls.map((call) => call.key)).toContain("DELETE /api/documents/2");
});

test("offers to try again when the list cannot load", async () => {
  stubApi({ "GET /api/documents": () => Response.json({ detail: "Server down" }, { status: 500 }) });
  render(<DocumentList names={names} />);
  expect((await screen.findByRole("alert")).textContent).toContain("Server down");
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
});
