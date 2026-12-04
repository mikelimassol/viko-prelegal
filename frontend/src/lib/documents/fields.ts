import { DEFAULT_TODAY, type DocumentSpec, type FieldSpec, type Values } from "./types";

/** Each field's default, with `DEFAULT_TODAY` as today's date. */
export function initialValues(document: DocumentSpec, today: string): Values {
  return Object.fromEntries(
    document.fields.map((field) => [field.id, field.default === DEFAULT_TODAY ? today : field.default]),
  );
}

/** The document's values: defaults overridden by the answers given for its fields. */
export function documentValues(document: DocumentSpec, today: string, answers: Values): Values {
  const values = initialValues(document, today);
  for (const field of document.fields) {
    if (field.id in answers) values[field.id] = answers[field.id];
  }
  return values;
}

/** Returns the number of years, or null unless it is a whole number from 1 to 99. */
function parseYears(value: string): number | null {
  return /^[1-9]\d?$/.test(value.trim()) ? Number(value) : null;
}

/** Formats an ISO date such as 2026-12-02, or returns "" if it is not a real date. */
function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return "";
  return date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

/** How a value reads in the document, or "" if it is missing or not valid. */
export function displayValue(field: FieldSpec, value: string): string {
  const trimmed = value.trim();
  if (field.kind === "date") return formatDate(trimmed);
  if (field.kind === "term") {
    if (trimmed === "open") return field.openLabel ?? "No fixed end";
    const years = parseYears(trimmed);
    if (years === null) return "";
    return `${years} ${years === 1 ? "year" : "years"} from the Effective Date`;
  }
  return trimmed;
}

export function validate(document: DocumentSpec, values: Values): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of document.fields) {
    const value = values[field.id]?.trim() ?? "";
    if (!value) {
      if (field.required) errors[field.id] = `Enter ${withArticle(field.label)}`;
    } else if (field.kind === "date" && !formatDate(value)) {
      errors[field.id] = "Enter a valid date";
    } else if (field.kind === "term" && !displayValue(field, value)) {
      errors[field.id] = "Enter a whole number from 1 to 99";
    }
  }
  return errors;
}

/** How the chat names a field, saying whose it is for party fields: "Customer notice address". */
export function fieldName(document: DocumentSpec, field: FieldSpec): string {
  return field.party ? `${document.parties[field.party - 1]} ${field.label.toLowerCase()}` : field.label;
}

/** The fields that stop the document being downloaded, in document order. */
export function missingFields(document: DocumentSpec, values: Values): FieldSpec[] {
  const errors = validate(document, values);
  return document.fields.filter((field) => errors[field.id]);
}

/** Lists names in a sentence: "A", "A and B", "A, B and C". */
export function listNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Names the PDF after the document and the parties' companies (or signers). */
export function pdfFileName(document: DocumentSpec, values: Values): string {
  const parties = [1, 2].map((n) => values[`party${n}Company`]?.trim() || values[`party${n}Name`] || "");
  return (
    [document.name, ...parties]
      .map((part) => part.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, ""))
      .filter(Boolean)
      .join("-") + ".pdf"
  );
}

function withArticle(label: string): string {
  const name = label.toLowerCase();
  return `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
}
