import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parseInline, parseMndaTemplate } from "./template";

const cover = readFileSync("../templates/Mutual-NDA-coverpage.md", "utf8");
const terms = readFileSync("../templates/Mutual-NDA.md", "utf8");

describe("parseInline", () => {
  test("parses bold text", () => {
    expect(parseInline("a **b** c")).toEqual([
      { kind: "text", text: "a " },
      { kind: "text", text: "b", bold: true },
      { kind: "text", text: " c" },
    ]);
  });

  test("tells links from placeholders", () => {
    expect(parseInline("[Version](https://x.test) [1 year(s)]")).toEqual([
      { kind: "text", text: "Version", href: "https://x.test" },
      { kind: "text", text: " " },
      { kind: "placeholder", text: "1 year(s)" },
    ]);
  });

  test("unwraps cover page term spans", () => {
    expect(parseInline('<span class="coverpage_link">Purpose</span>')).toEqual([
      { kind: "text", text: "Purpose" },
    ]);
  });
});

describe("parseMndaTemplate", () => {
  const template = parseMndaTemplate(cover, terms);

  test("reads the cover page headings in order", () => {
    expect(template.title).toBe("Mutual Non-Disclosure Agreement");
    expect(template.sections.map((s) => s.heading)).toEqual([
      "Purpose",
      "Effective Date",
      "MNDA Term",
      "Term of Confidentiality",
      "Governing Law & Jurisdiction",
      "MNDA Modifications",
    ]);
  });

  test("reads hints and options", () => {
    const term = template.sections[2];
    expect(term.hint).toBe("The length of this MNDA");
    expect(term.blocks.map((b) => b.kind)).toEqual(["option", "option"]);
  });

  test("keeps the signing statement out of the modifications section", () => {
    expect(template.sections[5].blocks).toHaveLength(1);
    expect(template.signingStatement[0].text).toMatch(/^By signing this Cover Page/);
  });

  test("reads the party rows with their hints", () => {
    expect(template.partyRows.map((r) => r.label)).toEqual([
      "Signature",
      "Print Name",
      "Title",
      "Company",
      "Notice Address",
      "Date",
    ]);
    expect(template.partyRows[4].hint).toBe("Use either email or postal address");
  });

  test("reads every standard clause with its wording intact", () => {
    expect(template.termsHeading).toBe("Standard Terms");
    expect(template.clauses).toHaveLength(11);
    expect(template.clauses[8].map((i) => i.text).join("")).toContain(
      "the laws of the State of Governing Law, without regard",
    );
  });

  test("keeps both Common Paper attributions", () => {
    for (const line of [template.coverAttribution, template.termsAttribution]) {
      expect(line.map((i) => i.text).join("")).toContain("CC BY 4.0");
    }
  });
});
