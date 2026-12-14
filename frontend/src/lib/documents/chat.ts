import { ApiError, api } from "../api";
import type { Values } from "./types";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** A message as the chat shows it and saves it, with what the app knows about it. */
export type ChatEntry = ChatMessage & {
  /** For an assistant reply: the fields it filled in, as the chat names them. */
  filled?: string[];
  /** For a download reminder written by the app, not the assistant. */
  reminder?: boolean;
};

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
  try {
    return await api<ChatTurn>("/api/chat", { method: "POST", json: request });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    // These carry a message written for the user; other errors do not.
    const explained = [0, 429, 502, 503].includes(error.status);
    throw new ChatError(
      explained ? error.message : "The assistant could not answer. Try again.",
      error.status === 503,
    );
  }
}
