import { Font, renderToBuffer } from "@react-pdf/renderer";
import { expect, test } from "vitest";
import { buildDocument } from "@/lib/documents/document";
import { initialValues } from "@/lib/documents/fields";
import { loadDocuments } from "@/lib/documents/load";
import { DocumentPdf, breakLongWord, registerFonts } from "./document-pdf";

const { documents, terms } = loadDocuments();

test.each(documents.map((d) => [d.name, d] as const))("renders the %s as a PDF", async (_, document) => {
  registerFonts("public");
  const values = { ...initialValues(document, "2026-12-04"), party1Name: "Νίκος Παπάς" };
  const pdf = await renderToBuffer(<DocumentPdf view={buildDocument(document, terms[document.id], values)} />);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(Font.getRegisteredFontFamilies()).toContain("Source Serif 4");
});

test("lets a long address wrap without adding hyphens", () => {
  expect(breakLongWord("Confidentiality")).toEqual(["Confidentiality"]);
  const parts = breakLongWord("a.very.long.email.address@example.test");
  expect(parts.length).toBeGreaterThan(1);
  for (const part of parts) expect(part).toMatchObject({ hyphen: null });
});
