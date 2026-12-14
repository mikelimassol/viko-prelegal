"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { getDocument, type SavedDocument } from "@/lib/documents/saved";
import type { Clause, DocumentSpec } from "@/lib/documents/types";
import { DocumentCreator } from "./document-creator";
import { buttonClass } from "./ui/button";

const NOT_FOUND = "This document does not exist or has been deleted.";

type Props = {
  documents: DocumentSpec[];
  terms: Record<string, Clause[]>;
};

/** Opens the draft named by `?id=`, or a new one without it. */
export function DocumentEditor({ documents, terms }: Props) {
  const id = useSearchParams().get("id");
  // The id a new draft got once saved. The URL then names it, but the editor that
  // created it stays open rather than loading it again.
  const [created, setCreated] = useState<string | null>(null);
  // Counts new drafts started on this page, so "New document" opens an empty editor.
  const [fresh, setFresh] = useState(0);
  const [previousId, setPreviousId] = useState(id);
  if (id !== previousId) {
    setPreviousId(id);
    // Moving to any other draft closes the one created here; going back to it loads it.
    if (id !== created) setCreated(null);
    if (id === null) setFresh((count) => count + 1);
  }
  const [loaded, setLoaded] = useState<{ id: string; document?: SavedDocument; failure?: string } | null>(null);
  const opening = id !== null && id !== created;
  const validId = id !== null && /^\d+$/.test(id);

  useEffect(() => {
    if (!opening || !validId) return;
    let current = true;
    getDocument(Number(id)).then(
      (document) => current && setLoaded({ id, document }),
      (error: unknown) =>
        current &&
        setLoaded({
          id,
          failure: error instanceof ApiError ? error.message : "This document could not be opened.",
        }),
    );
    return () => {
      current = false;
    };
  }, [id, opening, validId]);

  if (!opening) {
    return (
      <DocumentCreator
        key={`new-${fresh}`}
        documents={documents}
        terms={terms}
        onCreated={(draft) => {
          setCreated(String(draft));
          window.history.replaceState(null, "", `?id=${draft}`);
        }}
      />
    );
  }
  const result = loaded?.id === id ? loaded : null;
  const failure = validId ? result?.failure : NOT_FOUND;
  if (!failure && !result) {
    return (
      <p role="status" className="px-10 py-16 text-muted">
        Opening your document…
      </p>
    );
  }
  if (failure || !result?.document) {
    return (
      <div role="alert" className="mx-auto max-w-xl px-6 py-16 text-center">
        <p className="text-xl font-semibold text-brand-navy">{failure}</p>
        <Link href="/documents/" className={buttonClass("primary", "mt-6")}>
          Back to your documents
        </Link>
      </div>
    );
  }
  return <DocumentCreator key={id} documents={documents} terms={terms} saved={result.document} />;
}
