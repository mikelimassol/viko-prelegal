"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ChatError, GREETING, chooseMessage, sendChat, type ChatMessage } from "@/lib/documents/chat";
import type { DocumentSpec, Values } from "@/lib/documents/types";

type Props = {
  documents: DocumentSpec[];
  /** The document being drafted, or null while the user is choosing. */
  spec: DocumentSpec | null;
  values: Values;
  /** A document's values as they will be once it is chosen, defaults included. */
  valuesFor: (id: string) => Values;
  today: string;
  /** Called when the user picks a document from the list. */
  onChoose: (id: string) => void;
  /** Called when the assistant chose `id` in reply to a message sent while drafting `sentFrom`. */
  onAssistantChoose: (id: string, sentFrom: string | null) => void;
  /** Called with the assistant's changes and the values they were based on. */
  onUpdates: (updates: Values, basedOn: Values) => void;
  onUseForm: () => void;
  hidden: boolean;
};

/** Kept mounted while hidden, so the conversation survives switching to the form. */
export function DocumentChat(props: Props) {
  const { documents, spec, values, valuesFor, today, onChoose, onAssistantChoose, onUpdates, onUseForm, hidden } = props;
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<ChatError | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    // Before the first message, stay at the top so the greeting and list both show.
    if (log && messages.length > 1) log.scrollTop = log.scrollHeight;
  }, [messages, sending, failure]);

  /** `documentId` and `basedOn` are passed when the user has just picked a document. */
  async function send(history: ChatMessage[], documentId = spec?.id ?? null, basedOn = values) {
    setSending(true);
    setFailure(null);
    try {
      const turn = await sendChat({ messages: history, document: documentId, values: basedOn, today });
      setMessages([...history, { role: "assistant", content: turn.reply }]);
      onUpdates(turn.updates, basedOn);
      if (turn.document) onAssistantChoose(turn.document, documentId);
    } catch (error) {
      if (!(error instanceof ChatError)) throw error;
      setFailure(error);
    } finally {
      setSending(false);
    }
  }

  function say(content: string) {
    const history: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(history);
    return history;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setDraft("");
    void send(say(content));
  }

  function choose(choice: DocumentSpec) {
    onChoose(choice.id);
    // The chosen document is not rendered yet, so work out the values it will show.
    void send(say(chooseMessage(choice.name)), choice.id, valuesFor(choice.id));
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
        {!spec && messages.length === 1 && (
          <ul aria-label="Available documents" className="mr-10 grid gap-2 sm:grid-cols-2">
            {documents.map((choice) => (
              <li key={choice.id}>
                <button
                  type="button"
                  aria-label={choice.name}
                  aria-describedby={`${choice.id}-description`}
                  disabled={sending}
                  onClick={() => choose(choice)}
                  className="h-full w-full rounded border border-brand-blue bg-white px-3 py-2 text-left text-sm hover:bg-brand-blue/10 disabled:opacity-50"
                >
                  <span className="block font-semibold text-brand-navy">{choice.name}</span>
                  <span id={`${choice.id}-description`} className="mt-0.5 block text-xs text-muted">{choice.description}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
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
          placeholder={spec ? "Type your answer…" : "Choose a document or describe what you need…"}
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
