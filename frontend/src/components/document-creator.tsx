"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useAutosave, type SaveStatus } from "@/lib/documents/autosave";
import { GREETING, type ChatEntry } from "@/lib/documents/chat";
import { buildDocument } from "@/lib/documents/document";
import { documentValues, fieldName, missingFields, pdfFileName, validate } from "@/lib/documents/fields";
import { createDocument, type DocumentChanges, type SavedDocument } from "@/lib/documents/saved";
import type { Clause, DocumentSpec, Values } from "@/lib/documents/types";
import { DocumentChat, type DocumentChatHandle } from "./document-chat";
import { DocumentForm } from "./document-form";
import { DocumentPreview } from "./document-preview";
import { buttonClass } from "./ui/button";

type Props = {
  documents: DocumentSpec[];
  /** Each document's Standard Terms, by document id. */
  terms: Record<string, Clause[]>;
  /** The draft to reopen; without it the editor starts a new one. */
  saved?: SavedDocument;
  /** Called with the id a new draft gets when it is first saved. */
  onCreated?: (id: number) => void;
};

export function DocumentCreator({ documents, terms, saved, onCreated }: Props) {
  // The page is prerendered, so today's date is only known in the browser. A reopened
  // draft keeps the date it was started, so its "today" defaults do not move.
  const localToday = useSyncExternalStore(subscribeNever, todayIso, () => "");
  const today = saved?.createdOn ?? localToday;
  const [mode, setMode] = useState<"chat" | "form">("chat");
  const [documentId, setDocumentId] = useState<string | null>(saved?.documentType ?? null);
  // One set of answers for every document, so shared fields carry over on a switch.
  const [answers, setAnswers] = useState<Values>(saved?.answers ?? {});
  const [entries, setEntries] = useState<ChatEntry[]>(saved?.messages.length ? saved.messages : [GREETING]);
  // The saved draft, once there is one, and what the server holds for it.
  const [draftId, setDraftId] = useState<number | null>(saved?.id ?? null);
  const [stored, setStored] = useState<DocumentChanges | null>(saved ? changesOf(saved) : null);
  const [createFailed, setCreateFailed] = useState(false);
  const creating = useRef(false);
  const [showErrors, setShowErrors] = useState(false);
  const [activeField, setActiveField] = useState<string | null>(null);
  // The field the assistant last asked about; pointed out until it has an answer.
  const [askedField, setAskedField] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "creating" | "failed">("idle");
  const previewRef = useRef<HTMLElement>(null);
  const chatRef = useRef<DocumentChatHandle>(null);

  const spec = documents.find((d) => d.id === documentId) ?? null;
  const values = useMemo(() => (spec ? documentValues(spec, today, answers) : {}), [spec, today, answers]);
  const view = useMemo(
    () => spec && buildDocument(spec, terms[spec.id], values),
    [spec, terms, values],
  );
  const errors = useMemo(() => (spec ? validate(spec, values) : {}), [spec, values]);
  // Worked out from the document itself, so a field the assistant missed still shows.
  const missing = useMemo(() => (spec ? missingFields(spec, values) : []), [spec, values]);
  const pendingField = askedField && askedField in values && !values[askedField].trim() ? askedField : null;
  // In the chat, the preview points to the field just asked about; in the form, to the focused one.
  const highlighted = activeField ?? (mode === "chat" ? pendingField : null);

  // A draft is saved from the moment a document is chosen.
  useEffect(() => {
    if (draftId !== null || documentId === null || !today || creating.current) return;
    creating.current = true;
    createDocument(documentId, today).then(
      (created) => {
        setDraftId(created.id);
        setStored(changesOf(created));
        setCreateFailed(false);
        onCreated?.(created.id);
      },
      () => {
        // The next change tries again.
        creating.current = false;
        setCreateFailed(true);
      },
    );
  }, [draftId, documentId, today, answers, onCreated]);

  const changes = useMemo(
    () => ({ documentType: documentId ?? "", answers, messages: entries }),
    [documentId, answers, entries],
  );
  const autosave = useAutosave(draftId, changes, stored);
  const saveStatus: SaveStatus | null = createFailed ? "failed" : documentId === null ? null : draftId === null ? "saving" : autosave;

  useEffect(() => {
    const preview = previewRef.current;
    const target = highlighted && preview?.querySelector(`[data-field="${highlighted}"]`);
    if (!preview || !target || preview.scrollHeight <= preview.clientHeight) return;
    const offset = target.getBoundingClientRect().top - preview.getBoundingClientRect().top;
    preview.scrollTo({ top: preview.scrollTop + offset - preview.clientHeight / 3 });
  }, [highlighted]);

  function choose(id: string) {
    setDocumentId(id);
    setAskedField(null);
    setShowErrors(false);
    setStatus("idle");
  }

  /** Ignores the assistant's choice if the user picked another document meanwhile. */
  function chooseFromAssistant(id: string, sentFrom: string | null) {
    setDocumentId((current) => (current === sentFrom ? id : current));
  }

  /** Skips fields the user edited in the form while the assistant was answering. */
  function applyChatUpdates(updates: Values, basedOn: Values) {
    setAnswers((current) => {
      const unchanged = Object.entries(updates).filter(
        ([field]) => (field in current ? current[field] : basedOn[field]) === basedOn[field],
      );
      return { ...current, ...Object.fromEntries(unchanged) };
    });
  }

  /** Opens the form at the field the assistant asked about, or else the first gap. */
  function openForm() {
    const target = spec ? (pendingField ?? missing[0]?.id) : "document-choice";
    flushSync(() => setMode("form"));
    if (target) document.getElementById(target)?.focus();
  }

  async function download(event?: FormEvent) {
    event?.preventDefault();
    if (!spec || !view) return;
    if (missing.length > 0) {
      setShowErrors(true);
      // In the chat, say what is missing there rather than leaving the conversation.
      if (mode === "chat") {
        chatRef.current?.remindMissing();
        setAskedField(missing[0].id);
      } else openForm();
      return;
    }

    setStatus("creating");
    try {
      const { renderDocumentPdf } = await import("./document-pdf");
      saveFile(await renderDocumentPdf(view), pdfFileName(spec, values));
      setStatus("idle");
    } catch (error) {
      console.error(error);
      setStatus("failed");
    }
  }

  return (
    <main className="lg:grid lg:h-full lg:grid-cols-[minmax(24rem,30rem)_1fr]">
      <div className="flex flex-col lg:min-h-0">
        <div className="px-6 pt-8 pb-4 sm:px-10">
          <h1 className="text-3xl leading-tight font-semibold text-balance text-brand-navy">
            {spec ? `Draft a ${spec.name}` : "Draft a legal document"}
          </h1>
          <p className="mt-3 text-muted">
            Chat with the assistant or fill in the form, and the document updates as you go. Chat
            messages are sent to our AI provider.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="How to fill in the document" className="inline-flex rounded-md border border-line bg-white p-1">
              {(["chat", "form"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={mode === option}
                  onClick={option === "form" ? openForm : () => setMode("chat")}
                  className="rounded px-4 py-1.5 font-semibold text-brand-navy capitalize aria-pressed:bg-brand-navy aria-pressed:text-white"
                >
                  {option}
                </button>
              ))}
            </div>
            {saveStatus && <SaveIndicator status={saveStatus} />}
          </div>
        </div>

        <DocumentChat
          ref={chatRef}
          hidden={mode !== "chat"}
          documents={documents}
          spec={spec}
          entries={entries}
          onEntriesChange={setEntries}
          answers={answers}
          missing={spec ? missing.map((field) => fieldName(spec, field)) : []}
          today={today}
          onChoose={choose}
          onAssistantChoose={chooseFromAssistant}
          onUpdates={applyChatUpdates}
          onAsking={setAskedField}
          onUseForm={openForm}
        />
        <form
          hidden={mode !== "form"}
          noValidate
          onSubmit={download}
          className="px-6 pt-4 pb-10 sm:px-10 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
        >
          <label htmlFor="document-choice" className="text-xl font-semibold text-brand-navy">
            Document
          </label>
          <select
            id="document-choice"
            value={documentId ?? ""}
            onChange={(event) => choose(event.target.value)}
            className="mt-2 mb-10 block w-full rounded-md border border-line bg-white px-3 py-2 text-base text-ink"
          >
            <option value="" disabled>
              Choose a document…
            </option>
            {documents.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.name}
              </option>
            ))}
          </select>
          {spec && (
            <DocumentForm
              spec={spec}
              values={values}
              errors={showErrors ? errors : {}}
              onChange={(field, value) => setAnswers((current) => ({ ...current, [field]: value }))}
              onFocus={setActiveField}
              onBlur={() => setActiveField(null)}
            />
          )}
        </form>

        {spec && (
          <div className="sticky bottom-0 border-t border-line bg-canvas px-6 py-4 sm:px-10">
            {status === "failed" && (
              <p role="alert" className="mb-3 text-sm text-error">
                The PDF could not be created. Check your connection and try again.
              </p>
            )}
            <button
              type="button"
              onClick={() => void download()}
              disabled={status === "creating"}
              className={buttonClass("submit", "w-full py-3")}
            >
              {status === "creating" ? "Creating PDF…" : "Download PDF"}
            </button>
          </div>
        )}
      </div>

      <section
        ref={previewRef}
        tabIndex={0}
        aria-label="Document preview"
        className="bg-desk px-4 py-8 sm:px-10 lg:min-h-0 lg:overflow-y-auto"
      >
        {view ? (
          <DocumentPreview view={view} activeField={highlighted} />
        ) : (
          <div className="mx-auto max-w-[46rem] rounded-lg border-2 border-dashed border-line px-6 py-16 text-center">
            <p className="text-xl font-semibold text-brand-navy">Your document will appear here</p>
            <p className="mt-2 text-muted">
              Choose one of {documents.length} Common Paper agreements in the chat or the form.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

const SAVE_MESSAGES: Record<SaveStatus, string> = {
  saved: "Saved",
  saving: "Saving…",
  failed: "Not saved. Check your connection.",
};

function SaveIndicator({ status }: { status: SaveStatus }) {
  return (
    <p role="status" className={`text-sm ${status === "failed" ? "text-error" : "text-muted"}`}>
      {status === "saved" && <span aria-hidden="true">✓ </span>}
      {SAVE_MESSAGES[status]}
    </p>
  );
}

function changesOf(document: SavedDocument): DocumentChanges {
  return { documentType: document.documentType, answers: document.answers, messages: document.messages };
}

function subscribeNever() {
  return () => {};
}

function todayIso(): string {
  const now = new Date();
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function saveFile(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
