import {
  PARTY_NUMBERS,
  type FieldId,
  type MndaTemplate,
  type NdaValues,
  type PartyAttribute,
  type PartyFieldId,
  type PartyNumber,
} from "./types";

export const FIELD_LABELS: Record<FieldId, string> = {
  purpose: "Purpose",
  effectiveDate: "Effective date",
  mndaTerm: "MNDA term",
  mndaTermYears: "Number of years",
  confidentialityTerm: "Term of confidentiality",
  confidentialityTermYears: "Number of years",
  governingLaw: "Governing law",
  jurisdiction: "Jurisdiction",
  modifications: "Modifications",
  party1Name: "Print name",
  party1Title: "Title",
  party1Company: "Company",
  party1Address: "Notice address",
  party2Name: "Print name",
  party2Title: "Title",
  party2Company: "Company",
  party2Address: "Notice address",
};

/** The order in which the form shows the fields. */
export const FIELD_ORDER: FieldId[] = [
  "purpose",
  "effectiveDate",
  "mndaTerm",
  "mndaTermYears",
  "confidentialityTerm",
  "confidentialityTermYears",
  "governingLaw",
  "jurisdiction",
  "modifications",
  "party1Name",
  "party1Title",
  "party1Company",
  "party1Address",
  "party2Name",
  "party2Title",
  "party2Company",
  "party2Address",
];

const REQUIRED: FieldId[] = [
  "purpose",
  "effectiveDate",
  "governingLaw",
  "jurisdiction",
  "party1Name",
  "party1Address",
  "party2Name",
  "party2Address",
];

export function isRequired(field: FieldId): boolean {
  return REQUIRED.includes(field);
}

export function partyField(party: PartyNumber, attribute: PartyAttribute): PartyFieldId {
  return `party${party}${attribute}`;
}

export function initialValues(template: MndaTemplate): NdaValues {
  const purpose = template.sections[0].blocks[0].content
    .map((inline) => inline.text)
    .join("");
  const values = Object.fromEntries(FIELD_ORDER.map((id) => [id, ""])) as NdaValues;
  return {
    ...values,
    purpose,
    mndaTerm: "fixed",
    mndaTermYears: "1",
    confidentialityTerm: "fixed",
    confidentialityTermYears: "1",
  };
}

/** Returns the number of years, or null unless it is a whole number from 1 to 99. */
export function parseYears(value: string): number | null {
  return /^[1-9]\d?$/.test(value.trim()) ? Number(value) : null;
}

/** Formats an ISO date such as 2026-12-02, or returns "" if it is not a real date. */
export function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return "";
  return date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

export function validate(values: NdaValues): Partial<Record<FieldId, string>> {
  const errors: Partial<Record<FieldId, string>> = {};
  for (const field of REQUIRED) {
    if (!values[field].trim()) errors[field] = `Enter ${withArticle(FIELD_LABELS[field])}`;
  }
  if (!errors.effectiveDate && !formatDate(values.effectiveDate)) {
    errors.effectiveDate = "Enter a valid date";
  }
  for (const term of ["mndaTerm", "confidentialityTerm"] as const) {
    if (values[term] === "fixed" && parseYears(values[`${term}Years`]) === null) {
      errors[`${term}Years`] = "Enter a whole number from 1 to 99";
    }
  }
  return errors;
}

export function pdfFileName(values: NdaValues): string {
  const parties = PARTY_NUMBERS.map(
    (n) => values[partyField(n, "Company")].trim() || values[partyField(n, "Name")],
  );
  return (
    ["Mutual-NDA", ...parties]
      .map((part) => part.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, ""))
      .filter(Boolean)
      .join("-") + ".pdf"
  );
}

function withArticle(label: string): string {
  const name = label.toLowerCase();
  return `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
}
