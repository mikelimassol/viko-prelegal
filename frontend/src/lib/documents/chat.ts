import type { Values } from "./types";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/**
 * `document` is set when the assistant chose or switched the document in this turn;
 * `asking` is the field its reply asks about.
 */
export type ChatTurn = { reply: string; document: string | null; updates: Values; asking: string | null };

/** Shown first, and sent with the history so the assistant knows what it asked. */
export const GREETING: ChatMessage = {
  role: "assistant",
  content:
    "Hi! I can help you draft one of the documents below. Which one do you need? You can also tell me what you're trying to do and I'll suggest one.",
};

/** What the chat sends when the user picks a document from the list. */
export function chooseMessage(name: string): string {
  return `I'd like to draft a ${name}.`;
}

/** Empty in the exported build, which FastAPI serves from the same origin as the API. */
const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

export class ChatError extends Error {
  /** True when the assistant is not set up, so retrying will not help. */
  readonly unavailable: boolean;

  constructor(message: string, unavailable = false) {
    super(message);
    this.unavailable = unavailable;
  }
}

/**
 * Sends the conversation, the chosen document and every answer the user has given
 * (for any document), and returns the assistant's turn.
 */
export async function sendChat(request: {
  messages: ChatMessage[];
  document: string | null;
  answers: Values;
  today: string;
}): Promise<ChatTurn> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    throw new ChatError("The assistant could not be reached. Check your connection and try again.");
  }

  if (!response.ok) {
    // 502 and 503 carry a message written for the user; other errors do not.
    const body = [502, 503].includes(response.status) ? await response.json().catch(() => null) : null;
    throw new ChatError(
      typeof body?.detail === "string" ? body.detail : "The assistant could not answer. Try again.",
      response.status === 503,
    );
  }

  return response.json();
}
