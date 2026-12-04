"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { buildDocument } from "@/lib/mnda/document";
import { FIELD_ORDER, initialValues, pdfFileName, validate } from "@/lib/mnda/fields";
import type { FieldId, MndaTemplate, NdaValues } from "@/lib/mnda/types";
import { NdaChat } from "./nda-chat";
import { NdaForm } from "./nda-form";
import { NdaPreview } from "./nda-preview";

export function NdaCreator({ template }: { template: MndaTemplate }) {
  // The page is prerendered, so today's date is only known in the browser.
  const today = useSyncExternalStore(subscribeNever, todayIso, () => "");
  const [mode, setMode] = useState<"chat" | "form">("chat");
  const [answers, setAnswers] = useState<Partial<NdaValues>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [activeField, setActiveField] = useState<FieldId | null>(null);
  const [status, setStatus] = useState<"idle" | "creating" | "failed">("idle");
  const previewRef = useRef<HTMLElement>(null);

  const values: NdaValues = useMemo(
    () => ({ ...initialValues(template), effectiveDate: today, ...answers }),
    [template, today, answers],
  );
  const nda = useMemo(() => buildDocument(template, values), [template, values]);
  const errors = useMemo(() => validate(values), [values]);

  useEffect(() => {
    const preview = previewRef.current;
    const target = activeField && preview?.querySelector(`[data-field="${activeField}"]`);
    if (!preview || !target || preview.scrollHeight <= preview.clientHeight) return;
    const offset = target.getBoundingClientRect().top - preview.getBoundingClientRect().top;
    preview.scrollTo({ top: preview.scrollTop + offset - preview.clientHeight / 3 });
  }, [activeField]);

  /** Skips fields the user edited in the form while the assistant was answering. */
  function applyChatUpdates(updates: Partial<NdaValues>, basedOn: NdaValues) {
    setAnswers((current) => {
      const now: NdaValues = { ...initialValues(template), effectiveDate: today, ...current };
      const unchanged = Object.entries(updates).filter(
        ([field]) => now[field as FieldId] === basedOn[field as FieldId],
      );
      return { ...current, ...Object.fromEntries(unchanged) };
    });
  }

  async function download(event?: FormEvent) {
    event?.preventDefault();
    setShowErrors(true);
    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      // The form shows what is missing, so open it before focusing the first gap.
      flushSync(() => setMode("form"));
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setStatus("creating");
    try {
      const { renderNdaPdf } = await import("./nda-pdf");
      saveFile(await renderNdaPdf(nda), pdfFileName(values));
      setStatus("idle");
    } catch (error) {
      console.error(error);
      setStatus("failed");
    }
  }

  return (
    <main className="lg:grid lg:h-full lg:grid-cols-[minmax(24rem,30rem)_1fr]">
      <div className="flex flex-col lg:min-h-0">
        <div className="px-6 pt-10 pb-4 sm:px-10">
          <h1 className="text-3xl leading-tight font-semibold text-balance">Create a Mutual NDA</h1>
          <p className="mt-3 text-muted">
            Chat with the assistant or fill in the form. The document updates as you go. Chat
            messages are sent to our AI provider; nothing is saved.
          </p>
          <div role="group" aria-label="How to fill in the NDA" className="mt-6 inline-flex rounded border border-field bg-white p-1">
            {(["chat", "form"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => setMode(option)}
                className="rounded px-4 py-1.5 font-semibold capitalize aria-pressed:bg-desk aria-pressed:text-white"
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <NdaChat
          hidden={mode !== "chat"}
          values={values}
          today={today}
          onUpdates={applyChatUpdates}
          onUseForm={() => setMode("form")}
        />
        <form
          hidden={mode !== "form"}
          noValidate
          onSubmit={download}
          className="px-6 pt-4 pb-10 sm:px-10 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
        >
          <NdaForm
            values={values}
            errors={showErrors ? errors : {}}
            onChange={(field, value) => setAnswers((current) => ({ ...current, [field]: value }))}
            onFocus={setActiveField}
            onBlur={() => setActiveField(null)}
          />
        </form>

        <div className="sticky bottom-0 border-t border-field bg-form px-6 py-4 sm:px-10">
          {status === "failed" && (
            <p role="alert" className="mb-3 text-sm text-error">
              The PDF could not be created. Check your connection and try again.
            </p>
          )}
          <button
            type="button"
            onClick={() => void download()}
            disabled={status === "creating"}
            className="w-full rounded bg-desk px-4 py-3 font-semibold text-white hover:bg-desk-dark disabled:opacity-60"
          >
            {status === "creating" ? "Creating PDF…" : "Download PDF"}
          </button>
        </div>
      </div>

      <section
        ref={previewRef}
        tabIndex={0}
        aria-label="Document preview"
        className="bg-desk px-4 py-8 sm:px-10 lg:min-h-0 lg:overflow-y-auto"
      >
        <NdaPreview nda={nda} activeField={activeField} />
      </section>
    </main>
  );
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
