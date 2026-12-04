"use client";

import { useEffect, useImperativeHandle, useRef, useState, type FormEvent, type KeyboardEvent, type Ref } from "react";
import { ChatError, GREETING, chooseMessage, sendChat, type ChatMessage } from "@/lib/documents/chat";
import { fieldName, listNames, missingFields } from "@/lib/documents/fields";
import type { DocumentSpec, Values } from "@/lib/documents/types";

/** What the creator can ask of the chat. */
export type DocumentChatHandle = {
  /** Explains in the chat why the document cannot be downloaded yet. */
  remindMissing: () => void;
};

/** A message as the chat shows it, with what the app knows about it. */
type Entry = ChatMessage & {
  /** For an assistant reply: the fields it filled in, as the chat names them. */
  filled?: string[];
  /** For a download reminder written by the app, not the assistant. */
  reminder?: boolean;
};

type Props = {
  ref?: Ref<DocumentChatHandle>;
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
  /** Called with the field the assistant's latest reply asks about, if any. */
  onAsking: (field: string | null) => void;
  onUseForm: () => void;
  hidden: boolean;
};

/** How many missing fields the status line names before summarising the rest. */
const SHOWN_MISSING = 3;

/** Kept mounted while hidden, so the conversation survives switching to the form. */
export function DocumentChat(props: Props) {
  const { ref, documents, spec, values, valuesFor, today, onChoose, onAssistantChoose, onUpdates, onAsking, onUseForm, hidden } = props;
  const [entries, setEntries] = useState<Entry[]>([GREETING]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<ChatError | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  // Worked out from the document itself, so a field the assistant missed still shows.
  const missing = spec ? missingFields(spec, values).map((field) => fieldName(spec, field)) : [];

  useImperativeHandle(ref, () => ({
    remindMissing() {
      if (missing.length === 0) return;
      setEntries((current) => [
        ...current,
        {
          role: "assistant",
          content: `Before you can download the document, I still need the ${listNames(missing)}. Let's start with the ${missing[0]}.`,
          reminder: true,
        },
      ]);
    },
  }));

  useEffect(() => {
    const log = logRef.current;
    // Before the first message, stay at the top so the greeting and list both show.
    if (log && entries.length > 1) log.scrollTop = log.scrollHeight;
  }, [entries, sending, failure]);

  /** `documentId` and `basedOn` are passed when the user has just picked a document. */
  async function send(history: Entry[], documentId = spec?.id ?? null, basedOn = values) {
    setSending(true);
    setFailure(null);
    try {
      const turn = await sendChat({
        messages: history.map(({ role, content }) => ({ role, content })),
        document: documentId,
        values: basedOn,
        today,
      });
      const drafted = documents.find((d) => d.id === (turn.document ?? documentId));
      const filled = drafted
        ? drafted.fields.filter((field) => field.id in turn.updates).map((field) => fieldName(drafted, field))
        : [];
      // Appended to whatever is shown now, so a reminder added meanwhile stays.
      setEntries((current) => [...current, { role: "assistant", content: turn.reply, filled }]);
      onUpdates(turn.updates, basedOn);
      if (turn.document) onAssistantChoose(turn.document, documentId);
      onAsking(turn.asking);
    } catch (error) {
      if (!(error instanceof ChatError)) throw error;
      setFailure(error);
    } finally {
      setSending(false);
    }
  }

  function say(content: string) {
    const history: Entry[] = [...entries, { role: "user", content }];
    setEntries(history);
    return history;
  }

  /** Sends the conversation again, up to the user's last message. */
  function retry() {
    const lastUser = entries.findLastIndex((entry) => entry.role === "user");
    void send(entries.slice(0, lastUser + 1));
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

  const last = entries.at(-1)!;
  const showStatus = spec && last.role === "assistant" && entries.length > 1 && !sending;

  return (
    <div hidden={hidden} className="flex min-h-0 flex-1 flex-col">
      <div
        ref={logRef}
        role="log"
        aria-label="Conversation"
        className="flex-1 space-y-3 overflow-y-auto px-6 py-4 sm:px-10 max-lg:max-h-[60vh] max-lg:min-h-64"
      >
        {entries.map((entry, index) => (
          <div key={index} className={entry.role === "user" ? "ml-10" : "mr-10"}>
            <p
              className={
                entry.role === "user"
                  ? "rounded-lg bg-brand-blue px-4 py-2 whitespace-pre-wrap text-white"
                  : "rounded-lg border border-field bg-white px-4 py-2 whitespace-pre-wrap"
              }
            >
              <span className="sr-only">{entry.role === "user" ? "You: " : "Assistant: "}</span>
              {entry.content}
            </p>
            {entry.filled && entry.filled.length > 0 && (
              <p className="mt-1 px-1 text-xs text-desk">
                <span aria-hidden="true">✓ </span>Filled in: {listNames(entry.filled)}
              </p>
            )}
          </div>
        ))}
        {showStatus && (
          <div className="mr-10 px-1 text-xs">
            {missing.length > 0 ? (
              <p className="text-muted">
                Still needed:{" "}
                {missing.length > SHOWN_MISSING
                  ? `${missing.slice(0, SHOWN_MISSING).join(", ")} and ${missing.length - SHOWN_MISSING} more`
                  : listNames(missing)}
              </p>
            ) : (
              <p className="font-semibold text-desk">All required details are filled in. You can download the document.</p>
            )}
            {last.reminder && (
              <button
                type="button"
                onClick={onUseForm}
                className="mt-2 rounded border border-desk px-3 py-1 text-sm font-semibold text-desk hover:bg-white"
              >
                Fill in the form instead
              </button>
            )}
          </div>
        )}
        {!spec && entries.length === 1 && (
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
              onClick={failure.unavailable ? onUseForm : retry}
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
