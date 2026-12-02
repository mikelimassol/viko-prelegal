import { FIELD_LABELS, formatDate, isRequired, parseYears, partyField } from "./fields";
import {
  PARTY_NUMBERS,
  type Block,
  type FieldId,
  type Inline,
  type MndaTemplate,
  type NdaDocument,
  type NdaValues,
  type PartyAttribute,
  type TemplateInline,
  type TemplateSection,
} from "./types";

type SectionMapping = {
  /** Fields filling the section's placeholders, in order. */
  fields: FieldId[];
  /** Field choosing between the section's two options. */
  choice?: "mndaTerm" | "confidentialityTerm";
};

/** The cover page sections, in the order the template must have them. */
const SECTIONS: Record<string, SectionMapping> = {
  Purpose: { fields: ["purpose"] },
  "Effective Date": { fields: ["effectiveDate"] },
  "MNDA Term": { fields: ["mndaTermYears"], choice: "mndaTerm" },
  "Term of Confidentiality": { fields: ["confidentialityTermYears"], choice: "confidentialityTerm" },
  "Governing Law & Jurisdiction": { fields: ["governingLaw", "jurisdiction"] },
  "MNDA Modifications": { fields: [] },
};

const PARTY_ROWS: Record<string, PartyAttribute | null> = {
  Signature: null,
  "Print Name": "Name",
  Title: "Title",
  Company: "Company",
  "Notice Address": "Address",
  Date: null,
};

/**
 * Fills in the cover page. The Standard Terms stay word for word: they refer to the
 * cover page by defined term, and any changes to them belong under MNDA Modifications.
 */
export function buildDocument(template: MndaTemplate, values: NdaValues): NdaDocument {
  const headings = template.sections.map((section) => section.heading);
  if (headings.join("|") !== Object.keys(SECTIONS).join("|")) {
    throw new Error(`Mutual NDA: unexpected cover page sections: ${headings.join(", ")}`);
  }

  return {
    title: template.title,
    introHeading: template.introHeading,
    intro: fixedText(template.intro, "introduction"),
    sections: template.sections.map((section) => ({
      heading: section.heading,
      hint: section.hint,
      blocks: fillSection(section, values),
    })),
    signingStatement: fixedText(template.signingStatement, "signing statement"),
    partyRows: template.partyRows.map(({ label, hint }) => {
      const attribute = PARTY_ROWS[label];
      if (attribute === undefined) throw new Error(`Mutual NDA: unknown party row "${label}"`);
      return {
        label,
        hint,
        cells: PARTY_NUMBERS.map((party) => {
          if (attribute === null) return null;
          const field = partyField(party, attribute);
          return values[field].trim() || isRequired(field) ? fill(field, values) : null;
        }),
      };
    }),
    coverAttribution: fixedText(template.coverAttribution, "attribution"),
    termsHeading: template.termsHeading,
    clauses: template.clauses.map((clause) => fixedText(clause, "Standard Terms")),
    termsAttribution: fixedText(template.termsAttribution, "attribution"),
  };
}

function fillSection({ heading, blocks }: TemplateSection, values: NdaValues): Block[] {
  if (heading === "MNDA Modifications") {
    const value = values.modifications.trim() || "None.";
    return [
      { kind: "paragraph", content: [{ ...fill("modifications", values), value }] },
    ];
  }

  const { fields, choice } = SECTIONS[heading];
  const remaining = [...fields];
  const chosen = choice && values[choice] === "open" ? 1 : 0;
  let optionCount = 0;
  const filled = blocks.map((block): Block => {
    const content = block.content.map((inline): Inline => {
      if (inline.kind === "text") return inline;
      const field = remaining.shift();
      if (!field) throw new Error(`Mutual NDA: unmapped placeholder "${inline.text}" in "${heading}"`);
      return fill(field, values);
    });
    if (block.kind === "paragraph") return { kind: "paragraph", content };
    return { kind: "option", checked: optionCount++ === chosen, content };
  });
  if (remaining.length > 0) {
    throw new Error(`Mutual NDA: no placeholder for ${remaining.join(", ")} in "${heading}"`);
  }
  return filled;
}

function fill(field: FieldId, values: NdaValues) {
  return { kind: "fill" as const, field, value: displayValue(field, values), label: FIELD_LABELS[field] };
}

function displayValue(field: FieldId, values: NdaValues): string {
  const value = values[field].trim();
  if (field === "effectiveDate") return formatDate(value);
  if (field === "mndaTermYears" || field === "confidentialityTermYears") {
    const years = parseYears(value);
    if (years === null) return "";
    return years === 1 ? "1 year" : `${years} years`;
  }
  return value;
}

function fixedText(content: TemplateInline[], where: string): Inline[] {
  return content.map((inline) => {
    if (inline.kind === "placeholder") {
      throw new Error(`Mutual NDA: unexpected placeholder "${inline.text}" in ${where}`);
    }
    return inline;
  });
}
