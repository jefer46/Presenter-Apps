import type { CSSProperties } from "react";
import { parseInline, type InlineStyle } from "../lib/richText";

function spanStyle(style: InlineStyle): CSSProperties | undefined {
  const css: CSSProperties = {};
  if (style.bold) css.fontWeight = "bolder";
  if (style.italic) css.fontStyle = "italic";
  const lines = [style.underline && "underline", style.strike && "line-through"].filter(Boolean);
  if (lines.length) css.textDecorationLine = lines.join(" ");
  if (style.color) css.color = style.color;
  return Object.keys(css).length ? css : undefined;
}

/** Satu baris teks slide dengan format tebal/miring/garis bawah/coret/stabilo/warna. */
export function RichText({ text }: { text: string }) {
  const spans = parseInline(text);
  if (spans.length === 1 && !Object.keys(spans[0].style).length) return <>{spans[0].text}</>;
  return (
    <>
      {spans.map((span, i) => {
        const css = spanStyle(span.style);
        if (!css && !span.style.highlight) return span.text;
        return (
          <span key={i} className={span.style.highlight ? "rt rt--mark" : "rt"} style={css}>
            {span.text}
          </span>
        );
      })}
    </>
  );
}
