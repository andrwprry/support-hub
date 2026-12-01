/** Renders the small markdown subset the article renderer produces: #/## headings, numbered steps, notes, paragraphs. */
export function MarkdownPreview({ markdown }: { markdown: string }) {
  const blocks = markdown.split(/\n\n+/);
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      {blocks.map((b, i) => {
        if (b.startsWith("## ")) return <h3 key={i} className="pt-1 text-base font-semibold">{b.slice(3)}</h3>;
        if (b.startsWith("# ")) return <h2 key={i} className="text-lg font-semibold">{b.slice(2)}</h2>;
        if (b.startsWith("> ")) return <p key={i} className="border-l-2 border-inferred pl-3">{b.slice(2).replace(/^\*\*Note:\*\*\s*/, "Note: ")}</p>;
        if (/^\d+\. /.test(b))
          return <ol key={i} className="list-decimal space-y-1 pl-5">{b.split("\n").map((l, j) => <li key={j}>{l.replace(/^\d+\.\s*/, "")}</li>)}</ol>;
        return <p key={i}>{b}</p>;
      })}
    </div>
  );
}
