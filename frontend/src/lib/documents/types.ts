/** "term" holds a whole number of years from 1 to 99, or "open" for no fixed end. */
export type FieldKind = "text" | "multiline" | "date" | "term";

/** A field as documents.json defines it, shared by every document that uses it. */
/** A field default that stands for the user's local date. */
export const DEFAULT_TODAY = "today";

export type FieldDefinition = {
  label: string;
  kind: FieldKind;
  description: string;
  hint?: string;
  /** The starting value; `DEFAULT_TODAY` for the user's local date. */
  default?: string;
  /** For a term: what "open" means, such as "In perpetuity". */
  openLabel?: string;
  /** Shown on the cover page when an optional field is left blank. */
  empty?: string;
};

export type DocumentDefinition = {
  id: string;
  name: string;
  description: string;
  template: string;
  parties: [string, string];
  fields: string[];
  optional?: string[];
  labels?: Record<string, string>;
};

/** A detail every document asks for each party, such as the signer's name. */
export type PartyFieldDefinition = {
  attribute: string;
  label: string;
  /** For the assistant; "{role}" stands for the party. */
  description: string;
  hint?: string;
  required: boolean;
};

/** The whole of documents.json. */
export type Catalog = {
  partyFields: PartyFieldDefinition[];
  fields: Record<string, FieldDefinition>;
  documents: DocumentDefinition[];
};

/** One field of one document, with that document's label and requirement. */
export type FieldSpec = {
  id: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  required: boolean;
  default: string;
  openLabel?: string;
  empty?: string;
  /** The party, for the fields shown in the signature table rather than as key terms. */
  party?: 1 | 2;
};

export type DocumentSpec = {
  id: string;
  name: string;
  description: string;
  template: string;
  parties: [string, string];
  fields: FieldSpec[];
};

/** Field id to value; an empty string is not provided. */
export type Values = Record<string, string>;

export type TextInline = { text: string; bold?: boolean; href?: string };

/** A numbered clause of the Standard Terms; `number` is empty for a plain paragraph. */
export type Clause = { number: string; content: TextInline[]; children: Clause[] };

/** A field's answer in the document. `value` is empty when there is no usable answer. */
export type Fill = { field: string; value: string; label: string };

export type DocumentView = {
  title: string;
  intro: string;
  keyTerms: { label: string; hint?: string; fill: Fill }[];
  signingStatement: string;
  parties: [string, string];
  /** A null cell is left blank to be completed by hand; the signature row is taller. */
  partyRows: { label: string; hint?: string; signature: boolean; cells: (Fill | null)[] }[];
  termsHeading: string;
  clauses: Clause[];
  attribution: TextInline[];
};
