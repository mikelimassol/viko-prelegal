import type { Block, FieldId, Inline, NdaDocument } from "@/lib/mnda/types";

type Props = { nda: NdaDocument; activeField: FieldId | null };

export function NdaPreview({ nda, activeField }: Props) {
  const inline = (content: Inline[]) => <Content content={content} activeField={activeField} />;

  return (
    <article className="mx-auto max-w-[46rem] bg-white px-6 py-10 font-serif leading-relaxed text-black sm:px-14 sm:py-16">
      <h2 className="mb-6 text-3xl leading-tight font-bold text-balance">{nda.title}</h2>
      <h3 className="mt-6 font-bold">{nda.introHeading}</h3>
      <p className="mt-1">{inline(nda.intro)}</p>

      {nda.sections.map((section) => (
        <section key={section.heading} className="mt-6">
          <h3 className="font-bold">{section.heading}</h3>
          {section.hint && <p className="text-sm text-neutral-600">{section.hint}</p>}
          {section.blocks.map((block, index) => (
            <BlockView key={index} block={block}>{inline(block.content)}</BlockView>
          ))}
        </section>
      ))}

      <p className="mt-8">{inline(nda.signingStatement)}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-left text-sm [&_td]:border [&_td]:border-black [&_td]:p-2 [&_th]:border [&_th]:border-black [&_th]:p-2">
          <thead>
            <tr>
              <td />
              <th scope="col">Party 1</th>
              <th scope="col">Party 2</th>
            </tr>
          </thead>
          <tbody className="align-top">
            {nda.partyRows.map((row) => (
              <tr key={row.label} className={row.label === "Signature" ? "h-16" : undefined}>
                <th scope="row">
                  {row.label}
                  {row.hint && <span className="block font-normal text-neutral-600">{row.hint}</span>}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={index} className="wrap-anywhere">{cell && inline([cell])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-sm text-neutral-600">{inline(nda.coverAttribution)}</p>

      <h2 className="mt-14 mb-6 text-3xl leading-tight font-bold">{nda.termsHeading}</h2>
      {nda.clauses.map((clause, index) => (
        <p key={index} className="mt-4">
          {index + 1}. {inline(clause)}
        </p>
      ))}
      <p className="mt-6 text-sm text-neutral-600">{inline(nda.termsAttribution)}</p>
    </article>
  );
}

function BlockView({ block, children }: { block: Block; children: React.ReactNode }) {
  if (block.kind === "paragraph") return <p className="mt-1 whitespace-pre-line wrap-anywhere">{children}</p>;
  return (
    <p className="mt-2 flex gap-3">
      <span
        role="img"
        aria-label={block.checked ? "Selected" : "Not selected"}
        className="mt-1.5 size-3.5 shrink-0 border border-black p-0.5"
      >
        {block.checked && <span className="block size-full bg-black" />}
      </span>
      <span>{children}</span>
    </p>
  );
}

function Content({ content, activeField }: { content: Inline[]; activeField: FieldId | null }) {
  return content.map((inline, index) => {
    if (inline.kind === "fill") {
      const active = inline.field === activeField;
      return (
        <span
          key={index}
          data-field={inline.field}
          className={`${inline.value ? "text-pen" : "bg-highlighter px-1"} ${active ? "outline-2 outline-offset-2 outline-pen" : ""}`}
        >
          {inline.value || inline.label}
        </span>
      );
    }
    if (inline.href) {
      return <a key={index} href={inline.href} target="_blank" rel="noreferrer" className="underline">{inline.text}</a>;
    }
    return inline.bold ? <strong key={index}>{inline.text}</strong> : <span key={index}>{inline.text}</span>;
  });
}
