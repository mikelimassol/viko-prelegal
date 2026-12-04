import { describe, expect, test } from "vitest";
import { resolveCatalog } from "./catalog";
import { buildDocument } from "./document";
import { documentValues, fieldName, initialValues, listNames, missingFields, pdfFileName, validate } from "./fields";
import { loadDocuments } from "./load";
import type { DocumentSpec, Fill, Values } from "./types";

const { documents, terms } = loadDocuments();
const spec = (id: string) => documents.find((d) => d.id === id)!;
const nda = spec("mutual-nda");
const csa = spec("csa");
const TODAY = "2026-12-04";

const completeNda: Values = {
  ...initialValues(nda, TODAY),
  governingLaw: "Delaware",
  jurisdiction: "courts located in New Castle, DE",
  party1Name: "Ada Lovelace",
  party1Company: "Acme, Inc.",
  party1Address: "ada@acme.test",
  party2Name: "Νίκος Παπάς",
  party2Company: "Ελληνική ΑΕ",
  party2Address: "nikos@elliniki.test",
};

function keyTerm(document: DocumentSpec, values: Values, label: string): Fill {
  return buildDocument(document, terms[document.id], values).keyTerms.find((t) => t.label === label)!.fill;
}

describe("resolveCatalog", () => {
  test("lists all 11 documents", () => {
    expect(documents.map((d) => d.name)).toHaveLength(11);
    expect(documents.map((d) => d.id)).toContain("mutual-nda");
  });

  test("gives every document its key terms, then both parties' fields", () => {
    expect(csa.parties).toEqual(["Provider", "Customer"]);
    expect(csa.fields.at(-1)).toMatchObject({ id: "party2Address", label: "Notice Address", required: true, party: 2 });
    expect(csa.fields.find((f) => f.id === "technicalSupport")?.required).toBe(false);
    expect(csa.fields.find((f) => f.id === "jurisdiction")?.label).toBe("Chosen Courts");
    expect(nda.fields.find((f) => f.id === "jurisdiction")?.label).toBe("Jurisdiction");
  });

  test("rejects a document that uses an undefined field", () => {
    expect(() =>
      resolveCatalog({
        partyFields: [],
        fields: {},
        documents: [{ id: "x", name: "X", description: "", template: "x.md", parties: ["A", "B"], fields: ["missing"] }],
      }),
    ).toThrow(/missing/);
  });
});

describe("documentValues", () => {
  test("starts from defaults and today's date", () => {
    const values = initialValues(nda, TODAY);
    expect(values.effectiveDate).toBe(TODAY);
    expect(values.mndaTerm).toBe("1");
    expect(values.purpose).toMatch(/^Evaluating whether/);
  });

  test("carries over shared answers and ignores the rest", () => {
    const values = documentValues(csa, TODAY, { party1Company: "Acme", purpose: "NDA only", governingLaw: "Delaware" });
    expect(values.party1Company).toBe("Acme");
    expect(values.governingLaw).toBe("Delaware");
    expect(values).not.toHaveProperty("purpose");
  });
});

describe("buildDocument", () => {
  test("fills the key terms in their display form", () => {
    expect(keyTerm(nda, completeNda, "Effective Date").value).toBe("December 4, 2026");
    expect(keyTerm(nda, completeNda, "MNDA Term").value).toBe("1 year from the Effective Date");
    expect(keyTerm(nda, { ...completeNda, mndaTerm: "3" }, "MNDA Term").value).toBe("3 years from the Effective Date");
    expect(keyTerm(nda, { ...completeNda, confidentialityTerm: "open" }, "Term of Confidentiality").value).toBe("In perpetuity");
    expect(keyTerm(nda, completeNda, "Governing Law").value).toBe("Delaware");
  });

  test.each(["", "0", "1.5", "abc", "100"])("leaves the term blank when it is %j", (term) => {
    expect(keyTerm(nda, { ...completeNda, mndaTerm: term }, "MNDA Term")).toMatchObject({ value: "", label: "MNDA Term" });
  });

  test("shows what is missing for a required field", () => {
    expect(keyTerm(nda, { ...completeNda, governingLaw: " " }, "Governing Law").value).toBe("");
  });

  test("describes blank optional fields instead of leaving a gap", () => {
    expect(keyTerm(nda, completeNda, "MNDA Modifications").value).toBe("None.");
    expect(keyTerm(csa, initialValues(csa, TODAY), "Technical Support").value).toBe("Not specified.");
  });

  test("fills party cells and leaves signatures, dates and blank optional details for signing", () => {
    const view = buildDocument(nda, terms[nda.id], { ...completeNda, party2Company: "" });
    const cells = (label: string) => view.partyRows.find((r) => r.label === label)!.cells.map((c) => c?.value ?? null);
    expect(view.parties).toEqual(["Party 1", "Party 2"]);
    expect(cells("Print Name")).toEqual(["Ada Lovelace", "Νίκος Παπάς"]);
    expect(cells("Company")).toEqual(["Acme, Inc.", null]);
    expect(cells("Signature")).toEqual([null, null]);
    expect(cells("Date")).toEqual([null, null]);
  });

  test("uses the party roles of each document", () => {
    expect(buildDocument(csa, terms[csa.id], initialValues(csa, TODAY)).parties).toEqual(["Provider", "Customer"]);
  });

  test("keeps the Standard Terms unchanged", () => {
    expect(buildDocument(csa, terms[csa.id], initialValues(csa, TODAY)).clauses).toBe(terms[csa.id]);
  });
});

describe("validate", () => {
  test("accepts a complete document", () => {
    expect(validate(nda, completeNda)).toEqual({});
  });

  test("requires the essentials, not optional fields", () => {
    expect(Object.keys(validate(csa, initialValues(csa, TODAY))).sort()).toEqual(
      ["fees", "governingLaw", "jurisdiction", "party1Address", "party1Name", "party2Address", "party2Name", "product", "subscriptionPeriod"],
    );
  });

  test("explains each problem", () => {
    const errors = validate(nda, { ...completeNda, effectiveDate: "2026-02-31", mndaTerm: "0", governingLaw: "" });
    expect(errors).toEqual({
      effectiveDate: "Enter a valid date",
      mndaTerm: "Enter a whole number from 1 to 99",
      governingLaw: "Enter a governing law",
    });
  });

  test("accepts an open-ended term", () => {
    expect(validate(nda, { ...completeNda, mndaTerm: "open" })).toEqual({});
  });
});

describe("missingFields", () => {
  test("lists what stops the download, in document order", () => {
    const missing = missingFields(csa, { ...initialValues(csa, TODAY), fees: "$1", party2Name: "Bob" });
    expect(missing.map((field) => fieldName(csa, field))).toEqual([
      "Product",
      "Subscription Period",
      "Governing Law",
      "Chosen Courts",
      "Provider print name",
      "Provider notice address",
      "Customer notice address",
    ]);
  });

  test("is empty for a complete document", () => {
    expect(missingFields(nda, completeNda)).toEqual([]);
  });
});

describe("listNames", () => {
  test.each([
    [[], ""],
    [["A"], "A"],
    [["A", "B"], "A and B"],
    [["A", "B", "C"], "A, B and C"],
  ])("lists %j as %j", (names, sentence) => {
    expect(listNames(names)).toBe(sentence);
  });
});

describe("pdfFileName", () => {
  test("names the document and the parties by company, keeping non-Latin letters", () => {
    expect(pdfFileName(nda, completeNda)).toBe("Mutual-Non-Disclosure-Agreement-Acme-Inc-Ελληνική-ΑΕ.pdf");
  });

  test("falls back to the person's name", () => {
    expect(pdfFileName(nda, { ...completeNda, party1Company: "" })).toBe(
      "Mutual-Non-Disclosure-Agreement-Ada-Lovelace-Ελληνική-ΑΕ.pdf",
    );
  });
});
