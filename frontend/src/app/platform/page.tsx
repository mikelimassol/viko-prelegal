import { readFileSync } from "node:fs";
import path from "node:path";
import { NdaCreator } from "@/components/nda-creator";
import { parseMndaTemplate } from "@/lib/mnda/template";

const templatesDir = path.join(process.cwd(), "..", "templates");

export default function Home() {
  const template = parseMndaTemplate(
    readFileSync(path.join(templatesDir, "Mutual-NDA-coverpage.md"), "utf8"),
    readFileSync(path.join(templatesDir, "Mutual-NDA.md"), "utf8"),
  );
  return <NdaCreator template={template} />;
}
