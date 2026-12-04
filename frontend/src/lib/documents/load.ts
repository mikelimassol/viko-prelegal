import { readFileSync } from "node:fs";
import path from "node:path";
import { resolveCatalog } from "./catalog";
import { parseTerms } from "./terms";
import type { Catalog, Clause, DocumentSpec } from "./types";

/**
 * Reads documents.json and every document's Standard Terms from the repo root. Runs at
 * build time (and in tests), so a missing or changed template fails the build.
 */
export function loadDocuments(root = path.join(process.cwd(), "..")): {
  documents: DocumentSpec[];
  terms: Record<string, Clause[]>;
} {
  const catalog: Catalog = JSON.parse(readFileSync(path.join(root, "documents.json"), "utf8"));
  const documents = resolveCatalog(catalog);
  const terms = Object.fromEntries(
    documents.map((d) => [d.id, parseTerms(readFileSync(path.join(root, "templates", d.template), "utf8"))]),
  );
  return { documents, terms };
}
