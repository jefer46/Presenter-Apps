import type { CSSProperties } from "react";
import type { Art } from "../lib/slideTemplates";
import type { PlacedText, ResolvedTemplate } from "../lib/slideDesign";
import { RichText } from "./RichText";

function Shape({ a, colors }: { a: Art; colors: Record<string, string> }) {
  const fill = colors[a.s];
  const opacity = a.o;
  if (a.k === "r") return <rect x={a.x} y={a.y} width={a.w} height={a.h} rx={a.rx || undefined} fill={fill} opacity={opacity} />;
  if (a.k === "c") return <circle cx={a.x} cy={a.y} r={a.r} fill={fill} opacity={opacity} />;
  if (a.k === "o") return <circle cx={a.x} cy={a.y} r={a.r} fill="none" stroke={fill} strokeWidth={a.t} opacity={opacity} />;
  return a.t ? (
    <path d={a.d} fill="none" stroke={fill} strokeWidth={a.t} strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />
  ) : (
    <path d={a.d} fill={fill} opacity={opacity} />
  );
}

/** Latar polos untuk ayat, lirik, dan liturgi: warna template tanpa gambar di belakang teks. */
function plainArt(tpl: ResolvedTemplate): Art[] {
  const [main, accent] = (["c1", "c2", "c3"] as const).filter((s) => s !== tpl.def.page && tpl.def.colors[s]);
  return [
    { k: "c", s: main, x: 1920, y: 1080, r: 380, o: 0.16 },
    { k: "c", s: main, x: 0, y: 0, r: 300, o: 0.16 },
    { k: "r", s: main, x: 0, y: 1052, w: 1920, h: 28 },
    { k: "r", s: accent ?? main, x: 0, y: 1052, w: 420, h: 28 },
  ];
}

/** Gambar vektor template sebagai latar slide. */
export function TemplateArt({ tpl }: { tpl: ResolvedTemplate }) {
  const art = tpl.plain ? plainArt(tpl) : tpl.def.art;
  return (
    <svg className="tpl-art" viewBox="0 0 1920 1080" preserveAspectRatio="none" aria-hidden="true">
      <rect width="1920" height="1080" fill={tpl.colors[(tpl.plain && tpl.def.page) || "bg"]} />
      {art.map((a, i) => (
        <Shape key={i} a={a} colors={tpl.colors} />
      ))}
    </svg>
  );
}

const JUSTIFY = { top: "flex-start", middle: "center", bottom: "flex-end" } as const;

export function TemplateText({ placed, animate }: { placed: PlacedText[]; animate: boolean }) {
  return (
    <div className={animate ? "tpl slide__fade" : "tpl"}>
      {placed.map((f) => (
        <div
          key={f.key}
          className="tpl__field"
          style={
            {
              left: `${f.x}%`,
              top: `${f.y}%`,
              width: `${f.w}%`,
              height: `${f.h}%`,
              justifyContent: JUSTIFY[f.valign ?? "middle"],
              textAlign: f.align ?? "left",
              color: f.color,
              fontFamily: f.family,
              fontSize: `${f.size}cqh`,
              fontWeight: f.weight ?? 500,
              fontStyle: f.italic ? "italic" : undefined,
              textTransform: f.upper ? "uppercase" : undefined,
              letterSpacing: f.ls ? `${f.ls}em` : undefined,
              lineHeight: f.lh ?? 1.2,
            } as CSSProperties
          }
        >
          {f.text.split("\n").map((l, i) => (
            <div key={i}>
              <RichText text={l} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
