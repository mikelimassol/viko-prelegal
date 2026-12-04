import { Document, Font, Link, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { DISCLAIMER_TITLE } from "@/lib/documents/disclaimer";
import type { Clause, DocumentView, Fill, TextInline } from "@/lib/documents/types";

const FONT = "Source Serif 4";
const BLANK = "____________________";

const styles = StyleSheet.create({
  // Ligatures are off so that text such as "Confidential" can be searched and copied.
  page: { fontFamily: FONT, fontFeatureSettings: { liga: false }, fontSize: 10, lineHeight: 1.4, paddingTop: 56, paddingBottom: 64, paddingHorizontal: 64 },
  title: { fontSize: 18, fontWeight: "bold" },
  subtitle: { fontSize: 11, fontWeight: "bold", marginBottom: 8 },
  heading: { fontSize: 11, fontWeight: "bold", marginTop: 10 },
  hint: { fontSize: 8.5, color: "#555555" },
  paragraph: { marginTop: 4 },
  clause: { marginTop: 6 },
  nested: { marginLeft: 16 },
  attribution: { fontSize: 8.5, color: "#555555", marginTop: 16 },
  table: { marginTop: 12, borderTopWidth: 0.75, borderLeftWidth: 0.75, borderColor: "#000000" },
  row: { flexDirection: "row" },
  cell: { flex: 1, minHeight: 24, padding: 5, borderRightWidth: 0.75, borderBottomWidth: 0.75, borderColor: "#000000" },
  labelCell: { flex: 0.7 },
  signatureCell: { minHeight: 40 },
  bold: { fontWeight: "bold" },
  footer: { position: "absolute", top: 744, left: 64, right: 64, flexDirection: "row", justifyContent: "space-between", fontSize: 8.5, color: "#555555" },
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

export async function renderDocumentPdf(view: DocumentView): Promise<Blob> {
  registerFonts();
  return pdf(<DocumentPdf view={view} />).toBlob();
}

export function DocumentPdf({ view }: { view: DocumentView }) {
  return (
    <Document title={view.title}>
      <Page size="LETTER" style={styles.page}>
        <View fixed style={styles.footer}>
          <Text>{DISCLAIMER_TITLE}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <Text style={styles.title}>{view.title}</Text>
        <Text style={styles.subtitle}>Cover Page</Text>
        <Text style={styles.paragraph}>{view.intro}</Text>
        {view.keyTerms.map(({ label, hint, fill }) => (
          <View key={fill.field} wrap={false}>
            <Text style={styles.heading}>{label}</Text>
            {hint && <Text style={styles.hint}>{hint}</Text>}
            <Text style={styles.paragraph}><FillText fill={fill} /></Text>
          </View>
        ))}
        <View wrap={false}>
          <Text style={styles.clause}>{view.signingStatement}</Text>
          <PartyTable view={view} />
        </View>

        <Text style={styles.title} break>{view.termsHeading}</Text>
        <Clauses clauses={view.clauses} />
        <Text style={styles.attribution}><Content content={view.attribution} /></Text>
      </Page>
    </Document>
  );
}

function Clauses({ clauses }: { clauses: Clause[] }) {
  return clauses.map((clause, index) => (
    <View key={index}>
      <Text style={styles.clause}>
        {clause.number && <Text style={styles.bold}>{clause.number} </Text>}
        <Content content={clause.content} />
      </Text>
      {clause.children.length > 0 && (
        <View style={styles.nested}>
          <Clauses clauses={clause.children} />
        </View>
      )}
    </View>
  ));
}

function PartyTable({ view }: { view: DocumentView }) {
  return (
    <View style={styles.table}>
      <View style={styles.row}>
        <Text style={[styles.cell, styles.labelCell]} />
        {view.parties.map((party) => (
          <Text key={party} style={[styles.cell, styles.bold]}>{party}</Text>
        ))}
      </View>
      {view.partyRows.map((row) => (
        <View key={row.label} style={styles.row}>
          <View style={[styles.cell, styles.labelCell, row.signature ? styles.signatureCell : {}]}>
            <Text style={styles.bold}>{row.label}</Text>
            {row.hint && <Text style={styles.hint}>{row.hint}</Text>}
          </View>
          {row.cells.map((cell, index) => (
            <Text key={index} style={styles.cell}>{cell && <FillText fill={cell} />}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** The preview names a missing answer; on paper it becomes a line to write on. */
function FillText({ fill }: { fill: Fill }) {
  return <Text>{fill.value || BLANK}</Text>;
}

function Content({ content }: { content: TextInline[] }) {
  return content.map((inline, index) => {
    if (inline.href) return <Link key={index} src={inline.href}>{inline.text}</Link>;
    return <Text key={index} style={inline.bold ? styles.bold : {}}>{inline.text}</Text>;
  });
}
