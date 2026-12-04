import type { Catalog, DocumentDefinition, DocumentSpec, FieldDefinition, FieldSpec } from "./types";

/**
 * Every document has two parties with these fields after its key terms. The ids
 * (party1Name, party2Address, ...) are shared, so answers carry over between documents.
 * The backend's services/documents.py builds the same fields; change both together.
 */
const PARTY_FIELDS = [
  { attribute: "Name", label: "Print Name", hint: "The person signing", required: true },
  { attribute: "Title", label: "Title", required: false },
  { attribute: "Company", label: "Company", required: false },
  { attribute: "Address", label: "Notice Address", hint: "Use either email or postal address", required: true },
] as const;

/** Spells out each document's fields from the shared definitions in documents.json. */
export function resolveCatalog(catalog: Catalog): DocumentSpec[] {
  return catalog.documents.map((document) => resolveDocument(document, catalog.fields));
}

function resolveDocument(document: DocumentDefinition, fields: Record<string, FieldDefinition>): DocumentSpec {
  const keyTerms = document.fields.map((id): FieldSpec => {
    const definition = fields[id];
    if (!definition) throw new Error(`${document.id}: unknown field "${id}"`);
    return {
      id,
      label: document.labels?.[id] ?? definition.label,
      kind: definition.kind,
      hint: definition.hint,
      required: !document.optional?.includes(id),
      default: definition.default ?? "",
      openLabel: definition.openLabel,
      empty: definition.empty,
    };
  });
  const partyFields = ([1, 2] as const).flatMap((number) =>
    PARTY_FIELDS.map(
      ({ attribute, label, required, ...rest }): FieldSpec => ({
        id: `party${number}${attribute}`,
        label,
        kind: "text",
        hint: "hint" in rest ? rest.hint : undefined,
        required,
        default: "",
        party: { number, row: label },
      }),
    ),
  );
  return {
    id: document.id,
    name: document.name,
    description: document.description,
    template: document.template,
    parties: document.parties,
    fields: [...keyTerms, ...partyFields],
  };
}
