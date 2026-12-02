import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { buildDocument } from "./document";
import { initialValues, pdfFileName, validate } from "./fields";
import { parseMndaTemplate } from "./template";
import type { Inline, NdaValues } from "./types";

const template = parseMndaTemplate(
  readFileSync("../templates/Mutual-NDA-coverpage.md", "utf8"),
  readFileSync("../templates/Mutual-NDA.md", "utf8"),
);

const complete: NdaValues = {
  ...initialValues(template),
  effectiveDate: "2026-12-02",
  mndaTermYears: "2",
  governingLaw: "Delaware",
  jurisdiction: "courts located in New Castle, DE",
  party1Name: "Ada Lovelace",
  party1Company: "Acme, Inc.",
  party1Address: "ada@acme.test",
  party2Name: "Νίκος Παπάς",
  party2Company: "Ελληνική ΑΕ",
  party2Address: "nikos@elliniki.test",
};

const textOf = (content: Inline[]) =>
  content.map((i) => (i.kind === "text" ? i.text : i.value || `<${i.label}>`)).join("");

function section(values: NdaValues, heading: string) {
  return buildDocument(template, values).sections.find((s) => s.heading === heading)!;
}
const sectionText = (values: NdaValues, heading: string) =>
  section(values, heading).blocks.map((b) => textOf(b.content));

describe("initialValues", () => {
  test("takes the suggested purpose from the template", () => {
    expect(initialValues(template).purpose).toBe(
      "Evaluating whether to enter into a business relationship with the other party.",
    );
  });
});

describe("buildDocument", () => {
  test("fills in the cover page", () => {
    expect(sectionText(complete, "Purpose")).toEqual([complete.purpose]);
    expect(sectionText(complete, "Effective Date")).toEqual(["December 2, 2026"]);
    expect(sectionText(complete, "MNDA Term")[0]).toBe("Expires 2 years from Effective Date.");
    expect(sectionText(complete, "Governing Law & Jurisdiction")).toEqual([
      "Governing Law: Delaware",
      "Jurisdiction: courts located in New Castle, DE",
    ]);
  });

  test("writes one year in the singular", () => {
    const values = { ...complete, mndaTermYears: "1" };
    expect(sectionText(values, "MNDA Term")[0]).toBe("Expires 1 year from Effective Date.");
  });

  test.each([
    ["fixed", [true, false]],
    ["open", [false, true]],
  ])("ticks the option for a %s term", (mndaTerm, expected) => {
    const blocks = section({ ...complete, mndaTerm }, "MNDA Term").blocks;
    expect(blocks.map((b) => b.kind === "option" && b.checked)).toEqual(expected);
  });

  test.each(["", "0", "1.5", "abc", "100"])("leaves the term blank when the years are %j", (years) => {
    const values = { ...complete, mndaTermYears: years };
    expect(sectionText(values, "MNDA Term")[0]).toBe("Expires <Number of years> from Effective Date.");
  });

  test("leaves the date blank when it does not exist", () => {
    const values = { ...complete, effectiveDate: "2026-02-31" };
    expect(sectionText(values, "Effective Date")).toEqual(["<Effective date>"]);
  });

  test("shows what is missing when there is no answer", () => {
    const values = { ...complete, governingLaw: "  " };
    expect(sectionText(values, "Governing Law & Jurisdiction")[0]).toBe("Governing Law: <Governing law>");
  });

  test("states that there are no modifications when none are given", () => {
    expect(sectionText(complete, "MNDA Modifications")).toEqual(["None."]);
  });

  test("inserts the modifications in place of the template instruction", () => {
    const values = { ...complete, modifications: "Section 10 is deleted." };
    expect(sectionText(values, "MNDA Modifications")).toEqual(["Section 10 is deleted."]);
  });

  test("fills party cells and leaves signature and date for signing", () => {
    const rows = buildDocument(template, complete).partyRows;
    const cells = (label: string) =>
      rows.find((r) => r.label === label)!.cells.map((c) => c && textOf([c]));
    expect(cells("Print Name")).toEqual(["Ada Lovelace", "Νίκος Παπάς"]);
    expect(cells("Company")).toEqual(["Acme, Inc.", "Ελληνική ΑΕ"]);
    expect(cells("Signature")).toEqual([null, null]);
    expect(cells("Date")).toEqual([null, null]);
  });

  test("leaves the Standard Terms unchanged", () => {
    const doc = buildDocument(template, complete);
    expect(doc.clauses).toEqual(template.clauses);
  });

  test("ticks the right option when a paragraph comes first", () => {
    const changed = structuredClone(template);
    changed.sections[2].blocks.unshift({ kind: "paragraph", content: [] });
    const blocks = buildDocument(changed, complete).sections[2].blocks;
    expect(blocks.map((b) => b.kind === "option" && b.checked)).toEqual([false, true, false]);
  });

  test("rejects a template whose sections have changed", () => {
    const changed = structuredClone(template);
    changed.sections[1].heading = "Start Date";
    expect(() => buildDocument(changed, complete)).toThrow(/Start Date/);
  });

  test("rejects a template with an unmapped placeholder", () => {
    const changed = structuredClone(template);
    changed.sections[0].blocks[0].content.push({ kind: "placeholder", text: "New" });
    expect(() => buildDocument(changed, complete)).toThrow(/Purpose/);
  });
});

describe("validate", () => {
  test("accepts a complete form", () => {
    expect(validate(complete)).toEqual({});
  });

  test("requires the key information", () => {
    const empty = Object.fromEntries(Object.keys(complete).map((k) => [k, " "])) as NdaValues;
    expect(Object.keys(validate({ ...empty, mndaTerm: "fixed", confidentialityTerm: "fixed" })).sort()).toEqual(
      [
        "confidentialityTermYears",
        "effectiveDate",
        "governingLaw",
        "jurisdiction",
        "mndaTermYears",
        "party1Address",
        "party1Name",
        "party2Address",
        "party2Name",
        "purpose",
      ],
    );
  });

  test("does not ask for years when the term is open-ended", () => {
    expect(validate({ ...complete, mndaTerm: "open", mndaTermYears: "" })).toEqual({});
  });
});

describe("pdfFileName", () => {
  test("names the parties by company, keeping non-Latin letters", () => {
    expect(pdfFileName(complete)).toBe("Mutual-NDA-Acme-Inc-Ελληνική-ΑΕ.pdf");
  });

  test("falls back to the person's name", () => {
    expect(pdfFileName({ ...complete, party1Company: "" })).toBe(
      "Mutual-NDA-Ada-Lovelace-Ελληνική-ΑΕ.pdf",
    );
  });
});
