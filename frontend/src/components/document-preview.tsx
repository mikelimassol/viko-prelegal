import { memo } from "react";
import { DISCLAIMER, DISCLAIMER_TITLE } from "@/lib/documents/disclaimer";
import type { Clause, DocumentView, Fill, TextInline } from "@/lib/documents/types";

type Props = { view: DocumentView; activeField: string | null };

export function DocumentPreview({ view, activeField }: Props) {
  return (
    <article className="mx-auto max-w-[46rem] bg-white font-serif leading-relaxed text-black shadow-[0_1px_3px_rgb(3_33_71/0.12),0_12px_32px_-12px_rgb(3_33_71/0.25)]">
      <aside
        aria-label="Legal notice"
        className="border-b border-brand-yellow/60 bg-brand-yellow/15 px-6 py-3 font-sans text-sm text-brand-navy sm:px-14"
      >
        <strong className="font-semibold">{DISCLAIMER_TITLE}.</strong> {DISCLAIMER}
      </aside>
      <div className="px-6 py-10 sm:px-14 sm:py-14">
        <h2 className="mb-2 text-3xl leading-tight font-bold text-balance">{view.title}</h2>
        <p className="font-bold">Cover Page</p>
        <p className="mt-4">{view.intro}</p>

        <dl className="mt-6">
          {view.keyTerms.map(({ label, hint, fill }) => (
            <div key={fill.field} className="mt-5">
              <dt className="font-bold">{label}</dt>
              {hint && <dd className="text-sm text-neutral-600">{hint}</dd>}
              <dd className="mt-1 whitespace-pre-line wrap-anywhere">
                <FillView fill={fill} activeField={activeField} />
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-8">{view.signingStatement}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-left text-sm [&_td]:border [&_td]:border-black [&_td]:p-2 [&_th]:border [&_th]:border-black [&_th]:p-2">
            <thead>
              <tr>
                <td />
                {view.parties.map((party) => (
                  <th key={party} scope="col">{party}</th>
                ))}
              </tr>
            </thead>
            <tbody className="align-top">
              {view.partyRows.map((row) => (
                <tr key={row.label} className={row.signature ? "h-16" : undefined}>
                  <th scope="row">
                    {row.label}
                    {row.hint && <span className="block font-normal text-neutral-600">{row.hint}</span>}
                  </th>
                  {row.cells.map((cell, index) => (
                    <td key={index} className="wrap-anywhere">
                      {cell && <FillView fill={cell} activeField={activeField} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="mt-14 mb-2 text-3xl leading-tight font-bold">{view.termsHeading}</h2>
        <Clauses clauses={view.clauses} />
        <p className="mt-8 text-sm text-neutral-600">
          <Text content={view.attribution} />
        </p>
      </div>
    </article>
  );
}

/**
 * The Standard Terms never change while a document is open, so they skip re-rendering
 * on every keystroke and focus change; their nested clauses render with them.
 */
const Clauses = memo(function Clauses({ clauses }: { clauses: Clause[] }) {
  return clauses.map((clause, index) => (
    <div key={index} className="mt-3">
      <p>
        {clause.number && <span className="font-bold">{clause.number} </span>}
        <Text content={clause.content} />
      </p>
      {clause.children.length > 0 && (
        <div className="ml-6">
          <Clauses clauses={clause.children} />
        </div>
      )}
    </div>
  ));
});

function FillView({ fill, activeField }: { fill: Fill; activeField: string | null }) {
  const active = fill.field === activeField;
  return (
    <span
      data-field={fill.field}
      className={`${fill.value ? "text-pen" : "bg-highlighter px-1"} ${active ? "outline-2 outline-offset-2 outline-brand-blue" : ""}`}
    >
      {fill.value || fill.label}
    </span>
  );
}

function Text({ content }: { content: TextInline[] }) {
  return content.map((inline, index) => {
    if (inline.href) {
      return <a key={index} href={inline.href} target="_blank" rel="noreferrer" className="underline">{inline.text}</a>;
    }
    return inline.bold ? <strong key={index}>{inline.text}</strong> : <span key={index}>{inline.text}</span>;
  });
}
