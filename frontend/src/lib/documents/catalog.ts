import type { Catalog, DocumentDefinition, DocumentSpec, FieldSpec, PartyFieldDefinition } from "./types";

/**
 * Spells out each document's fields from documents.json: its key terms, then the party
 * fields for both parties. Party field ids (party1Name, party2Address, ...) are shared,
 * so answers carry over between documents. The backend's services/documents.py reads
 * the same file the same way.
 */
export function resolveCatalog(catalog: Catalog): DocumentSpec[] {
  return catalog.documents.map((document) => resolveDocument(document, catalog));
}

function resolveDocument(document: DocumentDefinition, catalog: Catalog): DocumentSpec {
  const keyTerms = document.fields.map((id): FieldSpec => {
    const definition = catalog.fields[id];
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
    catalog.partyFields.map(
      ({ attribute, label, hint, required }: PartyFieldDefinition): FieldSpec => ({
        id: `party${number}${attribute}`,
        label,
        kind: "text",
        hint,
        required,
        default: "",
        party: number,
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
