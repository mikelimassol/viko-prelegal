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
  vi.unstubAllGlobals();
});

const preview = () => within(screen.getByRole("region", { name: "Document preview" }));
const party = (n: number) => within(screen.getByRole("group", { name: `Party ${n}` }));

function renderForm() {
  render(<NdaCreator template={template} />);
  return userEvent.setup();
}

async function openForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "form" }));
}

/** Answers each chat request in turn and records what was sent. */
function stubChat(...responses: Response[]) {
  const requests: { messages: { role: string; content: string }[]; values: Record<string, string> }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      requests.push(JSON.parse(String(init.body)));
      return responses.shift() ?? Response.json({ reply: "OK", updates: {} });
    }),
  );
  return requests;
}

async function completeForm(user: ReturnType<typeof userEvent.setup>) {
  await openForm(user);
  await user.type(screen.getByLabelText("Governing law"), "Delaware");
  await user.type(screen.getByLabelText("Jurisdiction"), "courts located in New Castle, DE");
  for (const n of [1, 2]) {
    await user.type(party(n).getByLabelText("Print name"), `Person ${n}`);
    await user.type(party(n).getByLabelText(/^Company/), `Company ${n}`);
    await user.type(party(n).getByLabelText("Notice address"), `${n}@example.test`);
  }
}

test("shows form answers in the document as they are typed", async () => {
  const user = renderForm();
  await openForm(user);
  await user.type(screen.getByLabelText("Governing law"), "Delaware");
  expect(preview().getByText("Delaware")).toBeTruthy();
});

test("starts with today's date", () => {
  render(<NdaCreator template={template} />);
  const now = new Date();
  const today = now.toLocaleDateString("en-US", { dateStyle: "long" });
  expect(preview().getByText(today)).toBeTruthy();
});

test("opens the form at what is missing instead of downloading an incomplete document", async () => {
  const user = renderForm();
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
  const user = renderForm();
  await openForm(user);
  await user.type(screen.getByLabelText("Governing law"), "Delaware");
  const answer = preview().getByText("Delaware");
  expect(answer.className).toContain("outline-pen");
  await user.tab();
  expect(answer.className).not.toContain("outline-pen");
  expect(preview().getByText("Jurisdiction", { selector: "[data-field]" }).className).toContain("outline-pen");
  await user.click(screen.getByRole("heading", { level: 1 }));
  expect(preview().getByText("Jurisdiction", { selector: "[data-field]" }).className).not.toContain("outline-pen");
});

test("starts with the chat, greeting the user", () => {
  render(<NdaCreator template={template} />);
  expect(screen.getByRole("button", { name: "chat" }).getAttribute("aria-pressed")).toBe("true");
  expect(within(screen.getByRole("log")).getByText(/help you draft a Mutual NDA/)).toBeTruthy();
});

test("fills the document from the assistant's answer", async () => {
  const requests = stubChat(
    Response.json({ reply: "Who signs for Acme?", updates: { party1Company: "Acme Inc", governingLaw: "Delaware" } }),
  );
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Acme Inc and Globex, under Delaware law{Enter}");

  expect(await screen.findByText("Who signs for Acme?")).toBeTruthy();
  expect(preview().getByText("Acme Inc")).toBeTruthy();
  expect(preview().getByText("Delaware")).toBeTruthy();
  expect(requests[0].messages.map((message) => message.role)).toEqual(["assistant", "user"]);
  expect(requests[0].messages[1].content).toBe("Acme Inc and Globex, under Delaware law");
  expect(requests[0].values.party1Company).toBe("");
});

test("keeps the chat and form in step when switching", async () => {
  const requests = stubChat(
    Response.json({ reply: "Noted.", updates: { governingLaw: "Delaware" } }),
    Response.json({ reply: "Thanks.", updates: {} }),
  );
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Delaware law{Enter}");
  await screen.findByText("Noted.");

  await openForm(user);
  expect((screen.getByLabelText("Governing law") as HTMLInputElement).value).toBe("Delaware");
  await user.type(screen.getByLabelText("Jurisdiction"), "courts in Wilmington");

  await user.click(screen.getByRole("button", { name: "chat" }));
  expect(screen.getByText("Noted.")).toBeTruthy();
  await user.type(screen.getByLabelText("Message"), "That's all{Enter}");
  await screen.findByText("Thanks.");
  expect(requests[1].values.jurisdiction).toBe("courts in Wilmington");
});

test("keeps a form edit made while the assistant was answering", async () => {
  let answer: (response: Response) => void = () => {};
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Delaware law, Acme Inc{Enter}");

  await openForm(user);
  await user.type(screen.getByLabelText("Governing law"), "California");
  answer(Response.json({ reply: "Noted.", updates: { governingLaw: "Delaware", party1Company: "Acme Inc" } }));

  await user.click(screen.getByRole("button", { name: "chat" }));
  await screen.findByText("Noted.");
  expect(preview().getByText("California")).toBeTruthy();
  expect(preview().queryByText("Delaware")).toBeNull();
  expect(preview().getByText("Acme Inc")).toBeTruthy();
});

test("shows that the assistant is typing and blocks sending meanwhile", async () => {
  let answer: (response: Response) => void = () => {};
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

  expect(screen.getByRole("status").textContent).toContain("typing");
  await user.type(screen.getByLabelText("Message"), "Again");
  expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);

  answer(Response.json({ reply: "Hi there.", updates: {} }));
  expect(await screen.findByText("Hi there.")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
});

test("offers a retry when the assistant fails, without repeating the message", async () => {
  const requests = stubChat(
    Response.json({ detail: "The AI assistant could not answer. Try again." }, { status: 502 }),
    Response.json({ reply: "Back again.", updates: {} }),
  );
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

  expect((await screen.findByRole("alert")).textContent).toContain("could not answer");
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Back again.")).toBeTruthy();
  expect(screen.getAllByText("Hello")).toHaveLength(1);
  expect(requests[1].messages).toEqual(requests[0].messages);
});

test("sends the user to the form when the assistant is not set up", async () => {
  stubChat(Response.json({ detail: "The AI assistant is not set up. Use the form instead." }, { status: 503 }));
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

  expect((await screen.findByRole("alert")).textContent).toContain("not set up");
  await user.click(screen.getByRole("button", { name: "Use the form" }));
  expect(screen.getByLabelText("Governing law")).toBeTruthy();
  expect(screen.getByRole("button", { name: "form" }).getAttribute("aria-pressed")).toBe("true");
});

test("says so when the assistant cannot be reached", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");
  expect((await screen.findByRole("alert")).textContent).toContain("could not be reached");
});

test("Shift+Enter starts a new line instead of sending", async () => {
  const requests = stubChat();
  const user = renderForm();
  await user.type(screen.getByLabelText("Message"), "Line one{Shift>}{Enter}{/Shift}Line two");
  expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("Line one\nLine two");
  expect(requests).toEqual([]);
});
