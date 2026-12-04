import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { DocumentList } from "@/components/document-list";
import { PlatformShell } from "@/components/platform-shell";
import { loadDocuments } from "@/lib/documents/load";

export const metadata: Metadata = { title: "Your documents · Prelegal" };

export default function DocumentsPage() {
  const { documents } = loadDocuments();
  const names = Object.fromEntries(documents.map((document) => [document.id, document.name]));
  return (
    <AuthGate>
      <PlatformShell>
        <DocumentList names={names} />
      </PlatformShell>
    </AuthGate>
  );
}
