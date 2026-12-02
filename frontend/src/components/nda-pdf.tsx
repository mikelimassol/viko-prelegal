import { Document, Font, Link, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { Block, Inline, NdaDocument } from "@/lib/mnda/types";

const FONT = "Source Serif 4";
const BLANK = "____________________";

const styles = StyleSheet.create({
  // Ligatures are off so that text such as "Confidential" can be searched and copied.
  page: { fontFamily: FONT, fontFeatureSettings: { liga: false }, fontSize: 10, lineHeight: 1.4, paddingTop: 56, paddingBottom: 64, paddingHorizontal: 64 },
  title: { fontSize: 18, fontWeight: "bold", marginBottom: 12 },
  heading: { fontSize: 11, fontWeight: "bold", marginTop: 12 },
  hint: { fontSize: 8.5, color: "#555555" },
  paragraph: { marginTop: 4 },
  option: { flexDirection: "row", marginTop: 4 },
  optionText: { flex: 1 },
  box: { width: 9, height: 9, borderWidth: 0.75, borderColor: "#000000", marginTop: 3, marginRight: 8, padding: 1.5 },
  tick: { flex: 1, backgroundColor: "#000000" },
  clause: { marginTop: 8 },
  attribution: { fontSize: 8.5, color: "#555555", marginTop: 16 },
  table: { marginTop: 12, borderTopWidth: 0.75, borderLeftWidth: 0.75, borderColor: "#000000" },
  row: { flexDirection: "row" },
  cell: { flex: 1, minHeight: 24, padding: 5, borderRightWidth: 0.75, borderBottomWidth: 0.75, borderColor: "#000000" },
  labelCell: { flex: 0.7 },
  signatureCell: { minHeight: 40 },
  bold: { fontWeight: "bold" },
  footer: { position: "absolute", top: 744, left: 64, right: 64, textAlign: "center", fontSize: 8.5, color: "#555555" },
});

export function registerFonts(base = "") {
  Font.register({
    family: FONT,
    fonts: [
      { src: `${base}/fonts/SourceSerif4-Regular.ttf` },
      { src: `${base}/fonts/SourceSerif4-Bold.ttf`, fontWeight: "bold" },
    ],
  });
  Font.registerHyphenationCallback(breakLongWord);
}

/** Words are kept whole, except those too long for a table cell, which wrap without a hyphen. */
export function breakLongWord(word: string) {
  if (word.length <= 20) return [word];
  return Array.from(word, (string) => ({ string, hyphen: null }));
}

export async function renderNdaPdf(nda: NdaDocument): Promise<Blob> {
  registerFonts();
  return pdf(<NdaPdf nda={nda} />).toBlob();
}

export function NdaPdf({ nda }: { nda: NdaDocument }) {
  return (
    <Document title={nda.title}>
      <Page size="LETTER" style={styles.page}>
        <View fixed style={styles.footer}>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <Text style={styles.title}>{nda.title}</Text>
        <Text style={styles.heading}>{nda.introHeading}</Text>
        <Text style={styles.paragraph}><Content content={nda.intro} /></Text>
        {nda.sections.map((section) => (
          <View key={section.heading}>
            <Text style={styles.heading} minPresenceAhead={40}>{section.heading}</Text>
            {section.hint && <Text style={styles.hint}>{section.hint}</Text>}
            {section.blocks.map((block, index) => <BlockView key={index} block={block} />)}
          </View>
        ))}
        <View wrap={false}>
          <Text style={styles.clause}><Content content={nda.signingStatement} /></Text>
          <PartyTable rows={nda.partyRows} />
        </View>
        <Text style={styles.attribution}><Content content={nda.coverAttribution} /></Text>

        <Text style={styles.title} break>{nda.termsHeading}</Text>
        {nda.clauses.map((clause, index) => (
          <Text key={index} style={styles.clause}>
            {index + 1}. <Content content={clause} />
          </Text>
        ))}
        <Text style={styles.attribution}><Content content={nda.termsAttribution} /></Text>
      </Page>
    </Document>
  );
}

function BlockView({ block }: { block: Block }) {
  if (block.kind === "paragraph") {
    return <Text style={styles.paragraph}><Content content={block.content} /></Text>;
  }
  return (
    <View style={styles.option} wrap={false}>
      <View style={styles.box}>{block.checked && <View style={styles.tick} />}</View>
      <Text style={styles.optionText}><Content content={block.content} /></Text>
    </View>
  );
}

function PartyTable({ rows }: { rows: NdaDocument["partyRows"] }) {
  return (
    <View style={styles.table}>
      <View style={styles.row}>
        <Text style={[styles.cell, styles.labelCell]} />
        <Text style={[styles.cell, styles.bold]}>Party 1</Text>
        <Text style={[styles.cell, styles.bold]}>Party 2</Text>
      </View>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <View style={[styles.cell, styles.labelCell, row.label === "Signature" ? styles.signatureCell : {}]}>
            <Text style={styles.bold}>{row.label}</Text>
            {row.hint && <Text style={styles.hint}>{row.hint}</Text>}
          </View>
          {row.cells.map((cell, index) => (
            <Text key={index} style={styles.cell}>{cell && <Content content={[cell]} />}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function Content({ content }: { content: Inline[] }) {
  return content.map((inline, index) => {
    if (inline.kind === "fill") return <Text key={index}>{inline.value || BLANK}</Text>;
    if (inline.href) return <Link key={index} src={inline.href}>{inline.text}</Link>;
    return <Text key={index} style={inline.bold ? styles.bold : {}}>{inline.text}</Text>;
  });
}
