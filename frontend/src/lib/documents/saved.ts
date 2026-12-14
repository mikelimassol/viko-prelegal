import { api } from "../api";
import type { ChatEntry } from "./chat";
import type { Values } from "./types";

/** A draft as the server keeps it. */
export type SavedDocument = {
  id: number;
  documentType: string;
  answers: Values;
  messages: ChatEntry[];
  /** The user's local date when the draft started; "today" defaults use it. */
  createdOn: string;
  updatedAt: string;
};

/** A draft as the document list shows it. */
export type DocumentSummary = {
  id: number;
  documentType: string;
  title: string;
  /** Required fields that have a value, out of `required`. */
  filled: number;
  required: number;
  updatedAt: string;
};

/** What the editor saves; each save sends all of it. */
export type DocumentChanges = Pick<SavedDocument, "documentType" | "answers" | "messages">;

export function listDocuments(): Promise<DocumentSummary[]> {
  return api("/api/documents");
}

export function createDocument(documentType: string, createdOn: string): Promise<SavedDocument> {
  return api("/api/documents", { method: "POST", json: { documentType, createdOn } });
}

export function getDocument(id: number): Promise<SavedDocument> {
  return api(`/api/documents/${id}`);
}

/** `keepalive` lets the save finish while the page is closing. */
export function saveDocument(id: number, changes: DocumentChanges, keepalive = false): Promise<SavedDocument> {
  return api(`/api/documents/${id}`, { method: "PATCH", json: changes, keepalive });
}

export function deleteDocument(id: number): Promise<void> {
  return api(`/api/documents/${id}`, { method: "DELETE" });
}
