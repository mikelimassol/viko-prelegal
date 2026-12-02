// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { parseMndaTemplate } from "@/lib/mnda/template";
import { NdaCreator } from "./nda-creator";

const renderNdaPdf = vi.hoisted(() => vi.fn());
vi.mock("./nda-pdf", () => ({ renderNdaPdf }));

const template = parseMndaTemplate(
  readFileSync("../templates/Mutual-NDA-coverpage.md", "utf8"),
  readFileSync("../templates/Mutual-NDA.md", "utf8"),
);

let downloads: string[];

beforeEach(() => {
  downloads = [];
  renderNdaPdf.mockReset().mockResolvedValue(new Blob(["pdf"]));
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const preview = () => within(screen.getByRole("region", { name: "Document preview" }));
const party = (n: number) => within(screen.getByRole("group", { name: `Party ${n}` }));

async function completeForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Governing law"), "Delaware");
  await user.type(screen.getByLabelText("Jurisdiction"), "courts located in New Castle, DE");
  for (const n of [1, 2]) {
    await user.type(party(n).getByLabelText("Print name"), `Person ${n}`);
    await user.type(party(n).getByLabelText(/^Company/), `Company ${n}`);
    await user.type(party(n).getByLabelText("Notice address"), `${n}@example.test`);
  }
}

test("shows answers in the document as they are typed", async () => {
  const user = userEvent.setup();
  render(<NdaCreator template={template} />);
  await user.type(screen.getByLabelText("Governing law"), "Delaware");
  expect(preview().getByText("Delaware")).toBeTruthy();
});

test("starts with today's date", () => {
  render(<NdaCreator template={template} />);
  const now = new Date();
  const today = now.toLocaleDateString("en-US", { dateStyle: "long" });
  expect(preview().getByText(today)).toBeTruthy();
});

test("lists what is missing instead of downloading an incomplete document", async () => {
  const user = userEvent.setup();
  render(<NdaCreator template={template} />);
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  expect(screen.getByText("Enter a governing law")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByLabelText("Governing law"));
  expect(renderNdaPdf).not.toHaveBeenCalled();
});

test("downloads the completed document", async () => {
  const user = userEvent.setup();
  render(<NdaCreator template={template} />);
  await completeForm(user);
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  await waitFor(() => expect(downloads).toEqual(["Mutual-NDA-Company-1-Company-2.pdf"]));
  expect(renderNdaPdf.mock.calls[0][0].title).toBe("Mutual Non-Disclosure Agreement");
});

test("says so when the PDF cannot be created", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  renderNdaPdf.mockRejectedValue(new Error("boom"));
  const user = userEvent.setup();
  render(<NdaCreator template={template} />);
  await completeForm(user);
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  expect((await screen.findByRole("alert")).textContent).toContain("could not be created");
  expect(downloads).toEqual([]);
});

test("outlines an answer only while its field has focus", async () => {
  const user = userEvent.setup();
  render(<NdaCreator template={template} />);
  await user.type(screen.getByLabelText("Governing law"), "Delaware");
  const answer = preview().getByText("Delaware");
  expect(answer.className).toContain("outline-pen");
  await user.tab();
  expect(answer.className).not.toContain("outline-pen");
  expect(preview().getByText("Jurisdiction", { selector: "[data-field]" }).className).toContain("outline-pen");
  await user.click(screen.getByRole("heading", { level: 1 }));
  expect(preview().getByText("Jurisdiction", { selector: "[data-field]" }).className).not.toContain("outline-pen");
});
