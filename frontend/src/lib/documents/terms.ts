import type { Clause, TextInline } from "./types";

const LIST_ITEM = /^(?<indent> *)(?<marker>\d+|[a-z]+)\.\s+(?<text>.*)$/;
const INLINE = /\*\*(?<bold>.+?)\*\*|\[(?<linkText>[^\]]+)\]\((?<href>[^)]+)\)|<(?<url>https?:\/\/[^>\s]+)>/g;

/**
 * Reads Common Paper Standard Terms: nested numbered lists with section headings and
 * defined terms marked up as spans. The text is kept word for word.
 */
export function parseTerms(source: string): Clause[] {
  const clauses: Clause[] = [];
  /** The latest clause at each nesting level. */
  const open: Clause[] = [];

  for (const line of source.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("# ")) continue;
    const item = line.match(LIST_ITEM)?.groups;
    if (!item) {
      if (line.startsWith(" ")) throw new Error(`Standard Terms: unexpected indented line "${line.trim()}"`);
      clauses.push({ number: "", content: parseInline(line.trim()), children: [] });
      open.length = 0;
      continue;
    }

    const level = Math.floor(item.indent.length / 4);
    const parent = open[level - 1];
    if (level > 0 && !parent) throw new Error(`Standard Terms: "${line.trim()}" has no parent clause`);
    const siblings = parent ? parent.children : clauses;
    const clause = {
      number: clauseNumber(level, item.marker, siblings.length + 1, parent),
      content: parseInline(item.text),
      children: [],
    };
    siblings.push(clause);
    open.length = level;
    open.push(clause);
  }
  if (clauses.length === 0) throw new Error("Standard Terms: no clauses found");
  return clauses;
}

/** 1. → 1.1 → (a) → (i), whatever numbers the markdown list happens to use. */
function clauseNumber(level: number, marker: string, position: number, parent?: Clause): string {
  if (level === 0) return `${position}.`;
  if (level === 1) return `${parent!.number}${position}`;
  return `(${marker})`;
}

export function parseInline(source: string): TextInline[] {
  const content: TextInline[] = [];
  let end = 0;
  const text = unwrapSpans(source);
  for (const match of text.matchAll(INLINE)) {
    if (match.index > end) content.push({ text: text.slice(end, match.index) });
    const { bold, linkText, href, url } = match.groups!;
    if (bold) content.push({ text: bold, bold: true });
    else if (href) content.push({ text: linkText, href });
    else content.push({ text: url, href: url });
    end = match.index + match[0].length;
  }
  if (end < text.length) content.push({ text: text.slice(end) });
  return content.filter((inline) => inline.text);
}

/** Section headings become bold; defined-term and anchor spans keep only their text. */
function unwrapSpans(source: string): string {
  return source
    .replace(/<span (?!class="header_)[^>]*>(.*?)<\/span>/g, "$1")
    .replace(/<span class="header_\d"[^>]*>(.*?)<\/span>/g, (_, heading: string) => `**${heading.replaceAll("**", "")}**`);
}
