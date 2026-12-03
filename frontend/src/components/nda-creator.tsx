"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { buildDocument } from "@/lib/mnda/document";
import { FIELD_ORDER, initialValues, pdfFileName, validate } from "@/lib/mnda/fields";
import type { FieldId, MndaTemplate, NdaValues } from "@/lib/mnda/types";
import { NdaForm } from "./nda-form";
import { NdaPreview } from "./nda-preview";

export function NdaCreator({ template }: { template: MndaTemplate }) {
  // The page is prerendered, so today's date is only known in the browser.
  const today = useSyncExternalStore(subscribeNever, todayIso, () => "");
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

  async function download(event: FormEvent) {
    event.preventDefault();
    setShowErrors(true);
    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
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
      <form noValidate onSubmit={download} className="flex flex-col lg:min-h-0">
        <div className="px-6 py-10 sm:px-10 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <h1 className="text-3xl leading-tight font-semibold text-balance">Create a Mutual NDA</h1>
          <p className="mt-3 mb-10 text-muted">
            Your answers fill in the document as you type. They stay in this browser.
          </p>
          <NdaForm
            values={values}
            errors={showErrors ? errors : {}}
            onChange={(field, value) => setAnswers((current) => ({ ...current, [field]: value }))}
            onFocus={setActiveField}
            onBlur={() => setActiveField(null)}
          />
        </div>
        <div className="sticky bottom-0 border-t border-field bg-form px-6 py-4 sm:px-10">
          {status === "failed" && (
            <p role="alert" className="mb-3 text-sm text-error">
              The PDF could not be created. Check your connection and try again.
            </p>
          )}
          <button
            type="submit"
            disabled={status === "creating"}
            className="w-full rounded bg-desk px-4 py-3 font-semibold text-white hover:bg-desk-dark disabled:opacity-60"
          >
            {status === "creating" ? "Creating PDF…" : "Download PDF"}
          </button>
        </div>
      </form>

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
