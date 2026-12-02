import { readFileSync } from "node:fs";
import { Font, renderToBuffer } from "@react-pdf/renderer";
import { expect, test } from "vitest";
import { buildDocument } from "@/lib/mnda/document";
import { initialValues } from "@/lib/mnda/fields";
import { parseMndaTemplate } from "@/lib/mnda/template";
import { NdaPdf, breakLongWord, registerFonts } from "./nda-pdf";

test("renders the document as a PDF", async () => {
  registerFonts("public");
  const template = parseMndaTemplate(
    readFileSync("../templates/Mutual-NDA-coverpage.md", "utf8"),
    readFileSync("../templates/Mutual-NDA.md", "utf8"),
  );
  const values = { ...initialValues(template), governingLaw: "Delaware", party1Name: "Νίκος Παπάς" };
  const pdf = await renderToBuffer(<NdaPdf nda={buildDocument(template, values)} />);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(Font.getRegisteredFontFamilies()).toContain("Source Serif 4");
});

test("lets a long address wrap without adding hyphens", () => {
  expect(breakLongWord("Confidentiality")).toEqual(["Confidentiality"]);
  const parts = breakLongWord("a.very.long.email.address@example.test");
  expect(parts.length).toBeGreaterThan(1);
  for (const part of parts) expect(part).toMatchObject({ hyphen: null });
});
