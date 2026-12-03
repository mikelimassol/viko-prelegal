import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { NdaCreator } from "@/components/nda-creator";
import { PlatformShell } from "@/components/platform-shell";
import { parseMndaTemplate } from "@/lib/mnda/template";

export const metadata: Metadata = { title: "Mutual NDA creator · Prelegal" };

const templatesDir = path.join(process.cwd(), "..", "templates");

export default function PlatformPage() {
  const template = parseMndaTemplate(
    readFileSync(path.join(templatesDir, "Mutual-NDA-coverpage.md"), "utf8"),
    readFileSync(path.join(templatesDir, "Mutual-NDA.md"), "utf8"),
  );
  return (
    <AuthGate>
      <PlatformShell>
        <NdaCreator template={template} />
      </PlatformShell>
    </AuthGate>
  );
}
