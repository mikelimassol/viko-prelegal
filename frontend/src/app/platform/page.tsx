import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { DocumentCreator } from "@/components/document-creator";
import { PlatformShell } from "@/components/platform-shell";
import { loadDocuments } from "@/lib/documents/load";

export const metadata: Metadata = { title: "Draft a document · Prelegal" };

export default function PlatformPage() {
  const { documents, terms } = loadDocuments();
  return (
    <AuthGate>
      <PlatformShell>
        <DocumentCreator documents={documents} terms={terms} />
      </PlatformShell>
    </AuthGate>
  );
}
