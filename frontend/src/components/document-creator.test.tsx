// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadDocuments } from "@/lib/documents/load";
import { DocumentCreator } from "./document-creator";
import { stubApi } from "./test-api";

const renderDocumentPdf = vi.hoisted(() => vi.fn());
vi.mock("./document-pdf", () => ({ renderDocumentPdf }));

const { documents, terms } = loadDocuments();

type Request = { messages: { role: string; content: string }[]; document: string | null; answers: Record<string, string> };

let downloads: string[];

beforeEach(() => {
  downloads = [];
  renderDocumentPdf.mockReset().mockResolvedValue(new Blob(["pdf"]));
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
const party = (name: string) => within(screen.getByRole("group", { name }));
const turn = (
  reply: string,
  updates: Record<string, string> = {},
  document: string | null = null,
  asking: string | null = null,
) => Response.json({ reply, document, updates, asking });

function setup() {
  render(<DocumentCreator documents={documents} terms={terms} />);
  return userEvent.setup();
}

/** Requests to save drafts, in the order they were made. */
let saves: { key: string; body: Record<string, unknown> }[];

/** A chat answer, or a function that gives one when the request is made. */
type Reply = Response | (() => Response | Promise<Response>);

/**
 * Answers each chat request in turn and records what was sent. Creating and saving
 * draft 7 succeed, and are recorded in `saves`.
 */
function stubChat(...replies: Reply[]) {
  const requests: Request[] = [];
  const draft = (key: string, status: number) => (init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    saves.push({ key, body });
    return Response.json({ id: 7, answers: {}, messages: [], createdOn: "2026-12-04", updatedAt: "", ...body }, { status });
  };
  saves = [];
  stubApi({
    "POST /api/chat": (init) => {
      requests.push(JSON.parse(String(init.body)));
      const reply = replies.shift() ?? turn("OK");
      return typeof reply === "function" ? reply() : reply;
    },
    "POST /api/documents": draft("POST /api/documents", 201),
    "PATCH /api/documents/7": draft("PATCH /api/documents/7", 200),
  });
  return requests;
}

/** A chat reply that waits until the test calls `answer`. */
function pending() {
  let answer: (response: Response) => void = () => {};
  const reply = () => new Promise<Response>((resolve) => (answer = resolve));
  return { reply, answer: (response: Response) => answer(response) };
}

async function chooseInForm(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("button", { name: "form" }));
  await user.selectOptions(screen.getByLabelText("Document"), name);
}

async function completeNda(user: ReturnType<typeof userEvent.setup>) {
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");
  await user.type(screen.getByLabelText("Governing Law"), "Delaware");
  await user.type(screen.getByLabelText("Jurisdiction"), "courts located in New Castle, DE");
  for (const n of [1, 2]) {
    await user.type(party(`Party ${n}`).getByLabelText("Print Name"), `Person ${n}`);
    await user.type(party(`Party ${n}`).getByLabelText(/^Company/), `Company ${n}`);
    await user.type(party(`Party ${n}`).getByLabelText("Notice Address"), `${n}@example.test`);
  }
}

test("starts in the chat, asking which document and listing every one", () => {
  setup();
  expect(screen.getByRole("button", { name: "chat" }).getAttribute("aria-pressed")).toBe("true");
  expect(within(screen.getByRole("log")).getByText(/Which one do you need/)).toBeTruthy();
  const list = screen.getByRole("list", { name: "Available documents" });
  expect(within(list).getAllByRole("button")).toHaveLength(11);
  const csaButton = within(list).getByRole("button", { name: "Cloud Service Agreement" });
  expect(csaButton.getAttribute("aria-describedby")).toBe("csa-description");
  expect(within(list).getByText(/^Standard terms for selling and buying cloud software/)).toBeTruthy();
  expect(preview().getByText("Your document will appear here")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
});

test("picking a document from the list opens it and tells the assistant", async () => {
  const requests = stubChat(turn("Who are the provider and customer?"));
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Cloud Service Agreement" }));

  expect(await screen.findByText("Who are the provider and customer?")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Draft a Cloud Service Agreement");
  expect(preview().getByRole("heading", { name: "Cloud Service Agreement" })).toBeTruthy();
  expect(preview().getByRole("columnheader", { name: "Provider" })).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Available documents" })).toBeNull();
  expect(requests[0].document).toBe("csa");
  expect(requests[0].messages.at(-1)).toEqual({ role: "user", content: "I'd like to draft a Cloud Service Agreement." });
  expect(requests[0].answers).toEqual({});
});

test("opens the document the assistant chooses from a typed request", async () => {
  const requests = stubChat(turn("A Pilot Agreement fits. What product?", {}, "pilot"));
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "We want a customer to trial our product{Enter}");

  expect(await screen.findByText("A Pilot Agreement fits. What product?")).toBeTruthy();
  expect(requests[0].document).toBeNull();
  expect(requests[0].answers).toEqual({});
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Draft a Pilot Agreement");
});

test("keeps the choice open when the assistant cannot draft what was asked", async () => {
  stubChat(turn("Prelegal cannot draft an employment contract. A Professional Services Agreement is closest. Want that?"));
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "An employment contract please{Enter}");

  expect(await screen.findByText(/cannot draft an employment contract/)).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Draft a legal document");
  expect(preview().getByText("Your document will appear here")).toBeTruthy();
});

test("fills the document from the assistant's answer", async () => {
  const requests = stubChat(
    turn("Who signs for Acme?"),
    turn("Noted.", { party1Company: "Acme Inc", governingLaw: "Delaware" }),
  );
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Who signs for Acme?");
  await user.type(screen.getByLabelText("Message"), "Acme Inc and Globex, under Delaware law{Enter}");

  expect(await screen.findByText("Noted.")).toBeTruthy();
  expect(preview().getByText("Acme Inc")).toBeTruthy();
  expect(preview().getByText("Delaware")).toBeTruthy();
  expect(requests[1].document).toBe("mutual-nda");
  expect(requests[1].answers).toEqual({});
});

test("carries shared details over when the assistant switches document", async () => {
  const requests = stubChat(
    turn("Who are the parties?"),
    turn("Switching to a Cloud Service Agreement.", { party1Company: "Acme Inc", purpose: "Joint product" }, "csa"),
    turn("What is the product?"),
  );
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Who are the parties?");
  await user.type(screen.getByLabelText("Message"), "Acme Inc. Actually I need a SaaS contract{Enter}");
  await screen.findByText("Switching to a Cloud Service Agreement.");

  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Draft a Cloud Service Agreement");
  expect(preview().getByText("Acme Inc")).toBeTruthy();
  await user.type(screen.getByLabelText("Message"), "Widgets{Enter}");
  await screen.findByText("What is the product?");
  expect(requests[2].document).toBe("csa");
  // Every answer goes with each request; the backend takes those its document has.
  expect(requests[2].answers).toEqual({ party1Company: "Acme Inc", purpose: "Joint product" });
});

test("keeps a document picked in the form while the assistant was answering", async () => {
  const { reply, answer } = pending();
  stubChat(reply);
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "Something for a pilot{Enter}");

  await chooseInForm(user, "Service Level Agreement");
  answer(turn("A Pilot Agreement fits.", {}, "pilot"));
  await user.click(screen.getByRole("button", { name: "chat" }));
  await screen.findByText("A Pilot Agreement fits.");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Draft a Service Level Agreement");
});

test("lets the user choose and switch documents in the form", async () => {
  const user = setup();
  await chooseInForm(user, "Service Level Agreement");
  expect(screen.getByLabelText("Target Uptime")).toBeTruthy();
  expect(screen.getByRole("group", { name: "Customer" })).toBeTruthy();
  await user.type(party("Provider").getByLabelText(/^Company/), "Acme Inc");

  await user.selectOptions(screen.getByLabelText("Document"), "Pilot Agreement");
  expect(screen.queryByLabelText("Target Uptime")).toBeNull();
  expect((party("Provider").getByLabelText(/^Company/) as HTMLInputElement).value).toBe("Acme Inc");
  expect(preview().getByRole("heading", { name: "Pilot Agreement" })).toBeTruthy();
});

test("shows form answers in the document as they are typed", async () => {
  const user = setup();
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");
  await user.type(screen.getByLabelText("Governing Law"), "Delaware");
  expect(preview().getByText("Delaware")).toBeTruthy();
});

test("switches a term between years and open-ended", async () => {
  const user = setup();
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");
  expect(preview().getByText("1 year from the Effective Date", { selector: '[data-field="mndaTerm"]' })).toBeTruthy();
  await user.click(screen.getAllByLabelText("Continues until terminated in accordance with the terms of the MNDA")[0]);
  expect(preview().getByText(/Continues until terminated/, { selector: '[data-field="mndaTerm"]' })).toBeTruthy();
  expect((screen.getByLabelText("MNDA Term: number of years") as HTMLInputElement).disabled).toBe(true);
});

test("starts with today's date", async () => {
  const user = setup();
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");
  const today = new Date().toLocaleDateString("en-US", { dateStyle: "long" });
  expect(preview().getByText(today)).toBeTruthy();
});

test("in the form, opens the first gap instead of downloading an incomplete document", async () => {
  const user = setup();
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  expect(screen.getByText("Enter a governing law")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByLabelText("Governing Law"));
  expect(renderDocumentPdf).not.toHaveBeenCalled();
});

test("in the chat, says what is missing instead of leaving the conversation", async () => {
  const requests = stubChat(turn("Who are the parties?"), turn("Thanks."));
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Who are the parties?");
  await user.click(screen.getByRole("button", { name: "Download PDF" }));

  expect(screen.getByRole("button", { name: "chat" }).getAttribute("aria-pressed")).toBe("true");
  expect(renderDocumentPdf).not.toHaveBeenCalled();
  const reminder = within(screen.getByRole("log")).getByText(/^Before you can download the document, I still need the/);
  expect(reminder.textContent).toContain(
    "Governing Law, Jurisdiction, Party 1 print name, Party 1 notice address, Party 2 print name and Party 2 notice address. Let's start with the Governing Law.",
  );

  await user.type(screen.getByLabelText("Message"), "Delaware{Enter}");
  await screen.findByText("Thanks.");
  expect(requests[1].messages.at(-2)).toEqual({ role: "assistant", content: reminder.textContent!.replace(/^Assistant: /, "") });
});

test("offers the form after a download reminder, opened at the first gap", async () => {
  stubChat(turn("Who are the parties?"));
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Who are the parties?");
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  await user.click(screen.getByRole("button", { name: "Fill in the form instead" }));

  expect(screen.getByRole("button", { name: "form" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Enter a governing law")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByLabelText("Governing Law"));
});

test("points to the field the assistant asked about until it is answered", async () => {
  stubChat(turn("Which state's law governs it?", {}, null, "governingLaw"), turn("Which courts?", { governingLaw: "Delaware" }, null, "jurisdiction"));
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Which state's law governs it?");
  const asked = (field: string) => preview().getByText(/.+/, { selector: `[data-field="${field}"]` });
  expect(asked("governingLaw").className).toContain("outline-brand-blue");

  await user.type(screen.getByLabelText("Message"), "Delaware{Enter}");
  await screen.findByText("Which courts?");
  expect(asked("governingLaw").className).not.toContain("outline-brand-blue");
  expect(asked("jurisdiction").className).toContain("outline-brand-blue");
});

test("opening the form focuses the field the assistant asked about", async () => {
  stubChat(turn("Who signs for Party 1?", {}, null, "party1Name"));
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Who signs for Party 1?");
  await user.click(screen.getByRole("button", { name: "form" }));
  expect(document.activeElement).toBe(party("Party 1").getByLabelText("Print Name"));
});

test("opening the form without an assistant question focuses the first gap, or the document choice", async () => {
  const user = setup();
  await user.click(screen.getByRole("button", { name: "form" }));
  expect(document.activeElement).toBe(screen.getByLabelText("Document"));
  await user.selectOptions(screen.getByLabelText("Document"), "Pilot Agreement");
  await user.click(screen.getByRole("button", { name: "chat" }));
  await user.click(screen.getByRole("button", { name: "form" }));
  expect(document.activeElement).toBe(screen.getByLabelText("Product"));
});

test("shows what each reply filled in and what is still needed", async () => {
  stubChat(
    turn("Who are the parties?"),
    turn("Noted. Who signs for Globex?", { governingLaw: "Delaware", party2Address: "bob@globex.test" }),
  );
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Who are the parties?");
  const log = within(screen.getByRole("log"));
  expect(log.getByText(/^Still needed: Governing Law, Jurisdiction, Party 1 print name and 3 more$/)).toBeTruthy();

  await user.type(screen.getByLabelText("Message"), "Delaware law; Globex notices to bob@globex.test{Enter}");
  await screen.findByText("Noted. Who signs for Globex?");
  expect(log.getByText("Filled in: Governing Law and Party 2 notice address")).toBeTruthy();
  expect(log.getByText(/^Still needed: Jurisdiction, Party 1 print name, Party 1 notice address and 1 more$/)).toBeTruthy();
});

test("says when everything required is filled in", async () => {
  stubChat(turn("All set."));
  const user = setup();
  await completeNda(user);
  await user.click(screen.getByRole("button", { name: "chat" }));
  await user.type(screen.getByLabelText("Message"), "Anything else?{Enter}");
  await screen.findByText("All set.");
  expect(within(screen.getByRole("log")).getByText(/All required details are filled in/)).toBeTruthy();
});

test("downloads the completed document", async () => {
  const user = setup();
  await completeNda(user);
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  await waitFor(() => expect(downloads).toEqual(["Mutual-Non-Disclosure-Agreement-Company-1-Company-2.pdf"]));
  expect(renderDocumentPdf.mock.calls[0][0].title).toBe("Mutual Non-Disclosure Agreement");
});

test("says so when the PDF cannot be created", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  renderDocumentPdf.mockRejectedValue(new Error("boom"));
  const user = setup();
  await completeNda(user);
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  expect((await screen.findByRole("alert")).textContent).toContain("could not be created");
  expect(downloads).toEqual([]);
});

test("outlines an answer only while its field has focus", async () => {
  const user = setup();
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");
  await user.type(screen.getByLabelText("Governing Law"), "Delaware");
  const answer = preview().getByText("Delaware");
  expect(answer.className).toContain("outline-brand-blue");
  await user.tab();
  expect(answer.className).not.toContain("outline-brand-blue");
  expect(preview().getByText("Jurisdiction", { selector: "[data-field]" }).className).toContain("outline-brand-blue");
});

test("keeps a form edit made while the assistant was answering", async () => {
  const { reply, answer } = pending();
  stubChat(turn("Who are the parties?"), reply);
  const user = setup();
  await user.click(screen.getByRole("button", { name: "Mutual Non-Disclosure Agreement" }));
  await screen.findByText("Who are the parties?");
  await user.type(screen.getByLabelText("Message"), "Delaware law, Acme Inc{Enter}");

  await user.click(screen.getByRole("button", { name: "form" }));
  await user.type(screen.getByLabelText("Governing Law"), "California");
  answer(turn("Noted.", { governingLaw: "Delaware", party1Company: "Acme Inc" }));

  await user.click(screen.getByRole("button", { name: "chat" }));
  await screen.findByText("Noted.");
  expect(preview().getByText("California")).toBeTruthy();
  expect(preview().queryByText("Delaware")).toBeNull();
  expect(preview().getByText("Acme Inc")).toBeTruthy();
});

test("shows that the assistant is typing and blocks sending meanwhile", async () => {
  const { reply, answer } = pending();
  stubChat(reply);
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

  expect(screen.getByRole("status").textContent).toContain("typing");
  await user.type(screen.getByLabelText("Message"), "Again");
  expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);

  answer(turn("Hi there."));
  expect(await screen.findByText("Hi there.")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
});

test("offers a retry when the assistant fails, without repeating the message", async () => {
  const requests = stubChat(
    Response.json({ detail: "The AI assistant could not answer. Try again." }, { status: 502 }),
    turn("Back again."),
  );
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

  expect((await screen.findByRole("alert")).textContent).toContain("could not answer");
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Back again.")).toBeTruthy();
  expect(screen.getAllByText("Hello")).toHaveLength(1);
  expect(requests[1].messages).toEqual(requests[0].messages);
});

test("sends the user to the form when the assistant is not set up", async () => {
  stubChat(Response.json({ detail: "The AI assistant is not set up. Use the form instead." }, { status: 503 }));
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");

  expect((await screen.findByRole("alert")).textContent).toContain("not set up");
  await user.click(screen.getByRole("button", { name: "Use the form" }));
  expect(screen.getByLabelText("Document")).toBeTruthy();
  expect(screen.getByRole("button", { name: "form" }).getAttribute("aria-pressed")).toBe("true");
});

test("says so when the assistant cannot be reached", async () => {
  stubChat(() => Promise.reject(new TypeError("offline")));
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "Hello{Enter}");
  expect((await screen.findByRole("alert")).textContent).toContain("could not be reached");
});

test("Shift+Enter starts a new line instead of sending", async () => {
  const requests = stubChat();
  const user = setup();
  await user.type(screen.getByLabelText("Message"), "Line one{Shift>}{Enter}{/Shift}Line two");
  expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("Line one\nLine two");
  expect(requests).toEqual([]);
});

test("shows the legal-review disclaimer on the document", async () => {
  const user = setup();
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");
  expect(preview().getByRole("complementary", { name: "Legal notice" }).textContent).toMatch(
    /^Draft, subject to legal review\./,
  );
});

test("starts a saved draft when a document is chosen, then saves changes", async () => {
  stubChat();
  const created = vi.fn();
  render(<DocumentCreator documents={documents} terms={terms} onCreated={created} />);
  const user = userEvent.setup();
  await chooseInForm(user, "Mutual Non-Disclosure Agreement");

  await waitFor(() => expect(created).toHaveBeenCalledWith(7));
  expect(saves[0]).toMatchObject({ key: "POST /api/documents", body: { documentType: "mutual-nda" } });
  await user.type(screen.getByLabelText("Governing Law"), "Delaware");
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Saved"), { timeout: 3000 });
  const saved = saves.at(-1)!;
  expect(saved.key).toBe("PATCH /api/documents/7");
  expect(saved.body).toMatchObject({ documentType: "mutual-nda", answers: { governingLaw: "Delaware" } });
});

test("reopens a saved draft as it was, without saving it again", async () => {
  stubChat();
  const messages = [
    { role: "assistant" as const, content: "Which document do you need?" },
    { role: "user" as const, content: "An NDA" },
    { role: "assistant" as const, content: "Which state's law governs it?", filled: ["Purpose"] },
  ];
  render(
    <DocumentCreator
      documents={documents}
      terms={terms}
      saved={{
        id: 7,
        documentType: "mutual-nda",
        answers: { purpose: "Exploring a deal", party1Company: "Acme Inc" },
        messages,
        createdOn: "2025-03-01",
        updatedAt: "2025-03-01T10:00:00Z",
      }}
    />,
  );

  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Draft a Mutual Non-Disclosure Agreement");
  expect(within(screen.getByRole("log")).getByText("Which state's law governs it?")).toBeTruthy();
  expect(within(screen.getByRole("log")).getByText(/Filled in: Purpose/)).toBeTruthy();
  expect(preview().getByText("Acme Inc")).toBeTruthy();
  // The Effective Date defaults to the day the draft was started, not today.
  expect(preview().getByText("March 1, 2025")).toBeTruthy();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(saves).toEqual([]);
});
