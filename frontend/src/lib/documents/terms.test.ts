import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { loadDocuments } from "./load";
import { parseInline, parseTerms } from "./terms";
import type { Clause, TextInline } from "./types";

const templates = loadDocuments().documents.map((d) => d.template);
const read = (file: string) => readFileSync(`../templates/${file}`, "utf8");
const textOf = (content: TextInline[]) => content.map((i) => i.text).join("");

function flatten(clauses: Clause[]): Clause[] {
  return clauses.flatMap((clause) => [clause, ...flatten(clause.children)]);
}

describe("parseInline", () => {
  test("parses bold text, links and bare URLs", () => {
    expect(parseInline("a **b** [c](https://c.test) <https://d.test>")).toEqual([
      { text: "a " },
      { text: "b", bold: true },
      { text: " " },
      { text: "c", href: "https://c.test" },
      { text: " " },
      { text: "https://d.test", href: "https://d.test" },
    ]);
  });

  test("keeps the words of defined terms and drops anchors", () => {
    expect(
      parseInline('<span id="2.1.a"></span>If <span class="coverpage_link" id="x">Customer’s</span> data'),
    ).toEqual([{ text: "If Customer’s data" }]);
  });

  test("makes section headings bold, including the terms inside them", () => {
    expect(parseInline('<span class="header_3" id="1.1"><span class="keyterms_link">Provider</span> Duties.</span> Text')).toEqual([
      { text: "Provider Duties.", bold: true },
      { text: " Text" },
    ]);
  });
});

describe("parseTerms", () => {
  test("numbers nested clauses as 1., 1.1 and (a)", () => {
    const clauses = parseTerms("# Terms\n\n1. One\n    1. One one\n        a. Sub\n    2. One two\n2. Two\n");
    expect(clauses.map((c) => c.number)).toEqual(["1.", "2."]);
    expect(clauses[0].children.map((c) => c.number)).toEqual(["1.1", "1.2"]);
    expect(clauses[0].children[0].children.map((c) => [c.number, textOf(c.content)])).toEqual([["(a)", "Sub"]]);
  });

  test("keeps a closing paragraph unnumbered", () => {
    const clauses = parseTerms("1. One\n\nCommon Paper attribution.\n");
    expect(clauses.at(-1)).toEqual({ number: "", content: [{ text: "Common Paper attribution." }], children: [] });
  });

  test("rejects a clause nested under nothing", () => {
    expect(() => parseTerms("        a. Orphan\n")).toThrow(/no parent/);
  });

  test.each(templates)("reads %s without leaving markup behind", (file) => {
    const clauses = flatten(parseTerms(read(file)));
    expect(clauses.length).toBeGreaterThan(5);
    for (const clause of clauses) {
      expect(textOf(clause.content)).not.toMatch(/<\/?span|\*\*|\]\(|\\/);
    }
  });

  test("reads the Mutual NDA's clauses and attribution word for word", () => {
    const clauses = parseTerms(read("Mutual-NDA.md"));
    expect(clauses).toHaveLength(12);
    expect(textOf(clauses[8].content)).toContain("the laws of the State of Governing Law, without regard");
    expect(textOf(clauses[11].content)).toContain("CC BY 4.0");
  });

  test("reads the Cloud Service Agreement's sections and subsections", () => {
    const clauses = parseTerms(read("CSA.md"));
    expect(clauses[0].content[0]).toEqual({ text: "Service", bold: true });
    expect(clauses[0].children[0].number).toBe("1.1");
    expect(clauses[0].children[0].content[0]).toEqual({ text: "Access and Use.", bold: true });
  });
});
