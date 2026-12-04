import type { NdaValues } from "./types";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ChatTurn = { reply: string; updates: Partial<NdaValues> };

/** Shown first, and sent with the history so the assistant knows what it asked. */
export const GREETING: ChatMessage = {
  role: "assistant",
  content:
    "Hi! I'll help you draft a Mutual NDA. What will the two parties share confidential information for, and who are they?",
};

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

/** Sends the conversation and the current document, and returns the assistant's turn. */
export async function sendChat(request: {
  messages: ChatMessage[];
  values: NdaValues;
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
