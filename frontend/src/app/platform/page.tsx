import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGate } from "@/components/auth-gate";
import { DocumentEditor } from "@/components/document-editor";
import { PlatformShell } from "@/components/platform-shell";
import { loadDocuments } from "@/lib/documents/load";

export const metadata: Metadata = { title: "Draft a document · Prelegal" };

export default function PlatformPage() {
  const { documents, terms } = loadDocuments();
  return (
    <AuthGate>
      <PlatformShell fill>
        {/* The draft id is in the query string, which a static export only knows in the browser. */}
        <Suspense>
          <DocumentEditor documents={documents} terms={terms} />
        </Suspense>
      </PlatformShell>
    </AuthGate>
  );
}
