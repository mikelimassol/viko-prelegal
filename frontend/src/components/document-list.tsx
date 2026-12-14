"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { deleteDocument, listDocuments, type DocumentSummary } from "@/lib/documents/saved";
import { Disclaimer } from "./disclaimer";
import { buttonClass } from "./ui/button";
import { Notice } from "./ui/notice";

type Props = {
  /** Document names by id, for the type shown under each title. */
  names: Record<string, string>;
};

const edited = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** The user's saved drafts, newest first, with ways to open, delete and start one. */
export function DocumentList({ names }: Props) {
  const [drafts, setDrafts] = useState<DocumentSummary[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    listDocuments().then(
      (loaded) => current && setDrafts(loaded),
      (error: unknown) => current && setFailure(error instanceof ApiError ? error.message : "Your documents could not be loaded."),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  async function remove(id: number) {
    try {
      await deleteDocument(id);
      setDrafts((current) => current?.filter((draft) => draft.id !== id) ?? null);
    } catch (error) {
      setFailure(error instanceof ApiError ? error.message : "The document could not be deleted.");
    } finally {
      setConfirming(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10 sm:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-brand-navy">Your documents</h1>
          <p className="mt-2 text-muted">Drafts save as you work. Open one to carry on where you left off.</p>
        </div>
        <Link href="/platform/" className={buttonClass("primary")}>
          New document
        </Link>
      </div>

      {failure && (
        <Notice className="mt-8">
          <p>{failure}</p>
          <button
            type="button"
            onClick={() => {
              setFailure(null);
              setAttempt((count) => count + 1);
            }}
            className="mt-2 font-semibold underline"
          >
            Try again
          </button>
        </Notice>
      )}

      {drafts === null && !failure && (
        <p role="status" className="mt-10 text-muted">
          Loading your documents…
        </p>
      )}

      {drafts?.length === 0 && (
        <div className="mt-10 rounded-lg border border-dashed border-line bg-white px-6 py-12 text-center">
          <p className="text-lg font-semibold text-brand-navy">No documents yet</p>
          <p className="mx-auto mt-2 max-w-md text-muted">
            Start with an NDA, a cloud service agreement or any of the eleven Common Paper templates. The assistant asks
            for what each one needs.
          </p>
          <Link href="/platform/" className={buttonClass("primary", "mt-6")}>
            Draft your first document
          </Link>
        </div>
      )}

      {drafts && drafts.length > 0 && (
        <ul aria-label="Documents" className="mt-8 divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
          {drafts.map((draft) => {
            const complete = draft.filled >= draft.required;
            return (
              <li key={draft.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/platform/?id=${draft.id}`}
                    className="block truncate font-semibold text-brand-navy hover:text-brand-blue hover:underline"
                  >
                    {draft.title}
                  </Link>
                  <p className="mt-0.5 text-sm text-muted">
                    {/* The title is just the document's name until the parties are known. */}
                    {draft.title !== names[draft.documentType] && `${names[draft.documentType] ?? draft.documentType}. `}
                    Edited {edited.format(new Date(draft.updatedAt))}
                  </p>
                </div>
                <div className="w-40">
                  <p className={`text-sm ${complete ? "font-semibold text-success" : "text-muted"}`}>
                    {complete ? "Ready to download" : `${draft.filled} of ${draft.required} details`}
                  </p>
                  <div
                    role="progressbar"
                    aria-label={`${draft.title}: details filled in`}
                    aria-valuemin={0}
                    aria-valuemax={draft.required}
                    aria-valuenow={draft.filled}
                    className="mt-1 h-1.5 overflow-hidden rounded-full bg-desk"
                  >
                    <div
                      className={`h-full ${complete ? "bg-success" : "bg-brand-yellow"}`}
                      style={{ width: `${(100 * draft.filled) / Math.max(draft.required, 1)}%` }}
                    />
                  </div>
                </div>
                {confirming === draft.id ? (
                  <div className="flex items-center gap-2" role="group" aria-label={`Delete ${draft.title}?`}>
                    <span className="text-sm text-muted">Delete for good?</span>
                    <button type="button" onClick={() => void remove(draft.id)} className={buttonClass("danger", "px-3 py-1.5 text-sm")}>
                      Delete
                    </button>
                    <button type="button" onClick={() => setConfirming(null)} className={buttonClass("ghost", "px-3 py-1.5 text-sm")}>
                      Keep
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Link href={`/platform/?id=${draft.id}`} className={buttonClass("secondary", "px-3 py-1.5 text-sm")}>
                      Open
                    </Link>
                    <button
                      type="button"
                      aria-label={`Delete ${draft.title}`}
                      onClick={() => setConfirming(draft.id)}
                      className={buttonClass("ghost", "px-3 py-1.5 text-sm text-muted hover:text-error")}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Disclaimer className="mt-10" />
    </main>
  );
}
