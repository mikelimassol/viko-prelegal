"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ChatError, GREETING, sendChat, type ChatMessage } from "@/lib/mnda/chat";
import type { NdaValues } from "@/lib/mnda/types";

type Props = {
  values: NdaValues;
  today: string;
  /** Called with the assistant's changes and the values they were based on. */
  onUpdates: (updates: Partial<NdaValues>, basedOn: NdaValues) => void;
  onUseForm: () => void;
  hidden: boolean;
};

/** Kept mounted while hidden, so the conversation survives switching to the form. */
export function NdaChat({ values, today, onUpdates, onUseForm, hidden }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<ChatError | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, sending, failure]);

  async function send(history: ChatMessage[]) {
    setSending(true);
    setFailure(null);
    try {
      const turn = await sendChat({ messages: history, values, today });
      setMessages([...history, { role: "assistant", content: turn.reply }]);
      onUpdates(turn.updates, values);
    } catch (error) {
      if (!(error instanceof ChatError)) throw error;
      setFailure(error);
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    const history: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(history);
    setDraft("");
    void send(history);
  }

  function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <div hidden={hidden} className="flex min-h-0 flex-1 flex-col">
      <div
        ref={logRef}
        role="log"
        aria-label="Conversation"
        className="flex-1 space-y-3 overflow-y-auto px-6 py-4 sm:px-10 max-lg:max-h-[60vh] max-lg:min-h-64"
      >
        {messages.map((message, index) => (
          <p
            key={index}
            className={
              message.role === "user"
                ? "ml-10 rounded-lg bg-brand-blue px-4 py-2 whitespace-pre-wrap text-white"
                : "mr-10 rounded-lg border border-field bg-white px-4 py-2 whitespace-pre-wrap"
            }
          >
            <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
            {message.content}
          </p>
        ))}
        {sending && (
          <p role="status" className="mr-10 text-muted">
            Assistant is typing…
          </p>
        )}
        {failure && (
          <div role="alert" className="text-sm text-error">
            <p>{failure.message}</p>
            <button
              type="button"
              onClick={failure.unavailable ? onUseForm : () => void send(messages)}
              className="mt-2 rounded border border-error px-3 py-1 font-semibold hover:bg-white"
            >
              {failure.unavailable ? "Use the form" : "Retry"}
            </button>
          </div>
        )}
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 px-6 pb-4 sm:px-10">
        <label htmlFor="chat-message" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-message"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={sendOnEnter}
          placeholder="Type your answer…"
          className="block flex-1 resize-none rounded border border-field bg-white px-3 py-2 text-base text-black"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="rounded bg-brand-purple px-4 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
