export const PARTY_NUMBERS = [1, 2] as const;
export type PartyNumber = (typeof PARTY_NUMBERS)[number];
export type PartyAttribute = "Name" | "Title" | "Company" | "Address";
export type PartyFieldId = `party${PartyNumber}${PartyAttribute}`;

export type FieldId =
  | "purpose"
  | "effectiveDate"
  | "mndaTerm"
  | "mndaTermYears"
  | "confidentialityTerm"
  | "confidentialityTermYears"
  | "governingLaw"
  | "jurisdiction"
  | "modifications"
  | PartyFieldId;

/** Term fields hold "fixed" (a number of years) or "open" (no fixed end). */
export type NdaValues = Record<FieldId, string>;

/** Inline content as written in a template file. */
export type TemplateInline =
  | { kind: "text"; text: string; bold?: boolean; href?: string }
  | { kind: "placeholder"; text: string };

export type TemplateBlock =
  | { kind: "paragraph"; content: TemplateInline[] }
  | { kind: "option"; content: TemplateInline[] };

export type TemplateSection = {
  heading: string;
  hint?: string;
  blocks: TemplateBlock[];
};

export type TemplateRow = { label: string; hint?: string };

export type MndaTemplate = {
  title: string;
  introHeading: string;
  intro: TemplateInline[];
  sections: TemplateSection[];
  signingStatement: TemplateInline[];
  partyRows: TemplateRow[];
  coverAttribution: TemplateInline[];
  termsHeading: string;
  clauses: TemplateInline[][];
  termsAttribution: TemplateInline[];
};

/** Inline content with the user's answers filled in. */
export type Inline =
  | { kind: "text"; text: string; bold?: boolean; href?: string }
  /** `value` is empty when there is no usable answer; `label` says what is missing. */
  | { kind: "fill"; field: FieldId; value: string; label: string };

export type Block =
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "option"; checked: boolean; content: Inline[] };

export type NdaDocument = {
  title: string;
  introHeading: string;
  intro: Inline[];
  sections: { heading: string; hint?: string; blocks: Block[] }[];
  signingStatement: Inline[];
  /** A null cell is left blank to be completed by hand. */
  partyRows: { label: string; hint?: string; cells: (Inline | null)[] }[];
  coverAttribution: Inline[];
  termsHeading: string;
  clauses: Inline[][];
  termsAttribution: Inline[];
};
