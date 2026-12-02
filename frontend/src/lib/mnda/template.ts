import type { MndaTemplate, TemplateBlock, TemplateInline, TemplateRow, TemplateSection } from "./types";

const INLINE =
  /\*\*(?<bold>.+?)\*\*|\[(?<linkText>[^\]]+)\]\((?<href>[^)]+)\)|\[(?<placeholder>[^\]]+)\]|<span class="coverpage_link">(?<term>.+?)<\/span>/g;

export function parseInline(source: string): TemplateInline[] {
  const content: TemplateInline[] = [];
  let end = 0;
  for (const match of source.matchAll(INLINE)) {
    if (match.index > end) content.push({ kind: "text", text: source.slice(end, match.index) });
    const { bold, linkText, href, placeholder, term } = match.groups!;
    if (bold) content.push({ kind: "text", text: bold, bold: true });
    else if (href) content.push({ kind: "text", text: linkText, href });
    else if (placeholder) content.push({ kind: "placeholder", text: placeholder });
    else content.push({ kind: "text", text: term });
    end = match.index + match[0].length;
  }
  if (end < source.length) content.push({ kind: "text", text: source.slice(end) });
  return content;
}

/** Throws on unexpected template changes so the build fails rather than publishing a wrong document. */
export function parseMndaTemplate(coverSource: string, termsSource: string): MndaTemplate {
  return { ...parseCoverPage(coverSource), ...parseStandardTerms(termsSource) };
}

function parseCoverPage(source: string) {
  const lines = nonEmptyLines(source);
  const title = take(lines, /^# (.+)$/, "cover page title");
  const introHeading = take(lines, /^## (.+)$/, "cover page introduction");
  const intro = parseInline(take(lines, /^(.+)$/, "cover page introduction text"));

  const sections: TemplateSection[] = [];
  while (lines[0]?.startsWith("### ")) {
    const heading = lines.shift()!.slice("### ".length);
    const hint = lines[0]?.match(/^<label>(.+)<\/label>$/)?.[1];
    if (hint) lines.shift();

    const blocks: TemplateBlock[] = [];
    while (lines.length > 0 && !/^(### |By signing|\|)/.test(lines[0])) {
      const line = lines.shift()!;
      const option = line.match(/^- \[[ x]\]\s+(.+)$/)?.[1];
      blocks.push(
        option
          ? { kind: "option", content: parseInline(option) }
          : { kind: "paragraph", content: parseInline(line) },
      );
    }
    sections.push({ heading, hint, blocks });
  }

  const signingStatement = parseInline(take(lines, /^(By signing .+)$/, "signing statement"));
  const partyRows = parsePartyRows(lines);
  const coverAttribution = parseInline(take(lines, /^(Common Paper .+)$/, "cover page attribution"));
  return { title, introHeading, intro, sections, signingStatement, partyRows, coverAttribution };
}

function parsePartyRows(lines: string[]): TemplateRow[] {
  take(lines, /^(\|\| PARTY 1 \| PARTY 2 \|)$/, "party table");
  take(lines, /^(\|[\s:|-]+\|)$/, "party table divider");
  const rows: TemplateRow[] = [];
  while (lines[0]?.startsWith("|")) {
    const cell = lines.shift()!.split("|")[1].trim();
    const [, label, hint] = cell.match(/^(.+?)(?:\s*<label>(.+)<\/label>)?$/)!;
    rows.push({ label, hint });
  }
  return rows;
}

function parseStandardTerms(source: string) {
  const lines = nonEmptyLines(source);
  const termsHeading = take(lines, /^# (.+)$/, "Standard Terms heading");
  const clauses: TemplateInline[][] = [];
  while (lines[0]?.startsWith(`${clauses.length + 1}. `)) {
    clauses.push(parseInline(lines.shift()!.replace(/^\d+\. /, "")));
  }
  if (clauses.length === 0) throw new Error("Mutual NDA: no Standard Terms clauses found");
  const termsAttribution = parseInline(take(lines, /^(Common Paper .+)$/, "Standard Terms attribution"));
  return { termsHeading, clauses, termsAttribution };
}

function nonEmptyLines(source: string): string[] {
  return source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/** Removes the first line and returns what it captured. */
function take(lines: string[], pattern: RegExp, what: string): string {
  const line = lines.shift();
  const match = line?.match(pattern);
  if (!match) throw new Error(`Mutual NDA template: missing ${what}, found "${line ?? "end of file"}"`);
  return match[1];
}
