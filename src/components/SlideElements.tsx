import type { CSSProperties } from "react";
import type { SlideElement } from "../lib/types";
import { fontByName } from "../lib/display";

/** Gaya kotak (posisi, ukuran, putaran) satu benda dalam persen slide. */
export function elementBoxStyle(el: Pick<SlideElement, "x" | "y" | "w" | "h" | "rotate" | "opacity">): CSSProperties {
  return {
    left: `${el.x}%`,
    top: `${el.y}%`,
    width: `${el.w}%`,
    height: `${el.h}%`,
    transform: el.rotate ? `rotate(${el.rotate}deg)` : undefined,
    opacity: el.opacity ?? undefined,
  };
}

function frameStyle(el: SlideElement): CSSProperties {
  const style: CSSProperties = {};
  if (el.fill) style.background = el.fill;
  if (el.stroke && (el.strokeWidth ?? 0) > 0) style.border = `${el.strokeWidth}cqh solid ${el.stroke}`;
  if (el.radius) style.borderRadius = `${el.radius}cqh`;
  return style;
}

const JUSTIFY = { top: "flex-start", middle: "center", bottom: "flex-end" } as const;

function TextElement({ el }: { el: SlideElement }) {
  const font = fontByName(el.font);
  const style: CSSProperties = {
    ...frameStyle(el),
    justifyContent: JUSTIFY[el.valign ?? "middle"],
    textAlign: el.align ?? "center",
    fontSize: `${el.size ?? 8}cqh`,
    fontFamily: font?.family,
    color: el.color ?? undefined,
    fontWeight: el.bold ? 700 : undefined,
    fontStyle: el.italic ? "italic" : undefined,
    textShadow: el.shadow ? undefined : "none",
  };
  return (
    <div className="slide-el__text" style={style}>
      <div>{el.text ?? ""}</div>
    </div>
  );
}

function MediaElement({ el, playback, sharp }: { el: SlideElement; playback: boolean; sharp: boolean }) {
  const media = el.media;
  const style: CSSProperties = {
    objectFit: el.fit ?? "contain",
    borderRadius: el.radius ? `${el.radius}cqh` : undefined,
  };
  if (!media) return <div className="slide-el__missing" />;
  if (media.kind === "video" && playback) {
    return <video src={media.src} poster={media.poster ?? undefined} autoPlay muted loop playsInline style={style} />;
  }
  const src = media.kind === "video" ? media.poster : sharp || !media.poster ? media.src : media.poster;
  return src ? <img src={src} alt="" style={style} draggable={false} /> : <div className="slide-el__missing" />;
}

function ShapeElement({ el }: { el: SlideElement }) {
  if (el.shape === "line") {
    const thick = Math.max(0.2, el.strokeWidth ?? 0.6);
    return (
      <div className="slide-el__line">
        <div style={{ height: `${thick}cqh`, background: el.stroke ?? el.fill ?? "#ffffff", borderRadius: `${thick}cqh` }} />
      </div>
    );
  }
  const style = frameStyle(el);
  if (el.shape === "ellipse") style.borderRadius = "50%";
  return <div className="slide-el__shape" style={style} />;
}

/** Isi satu benda tanpa kotak posisinya (dipakai lapisan slide dan editor). */
export function ElementContent({ el, playback = false, sharp = false }: { el: SlideElement; playback?: boolean; sharp?: boolean }) {
  if (el.kind === "text") return <TextElement el={el} />;
  if (el.kind === "media") return <MediaElement el={el} playback={playback} sharp={sharp} />;
  return <ShapeElement el={el} />;
}

/** Lapisan benda bebas di atas latar dan teks tema. */
export function SlideElements({
  elements,
  playback,
  sharp,
}: {
  elements: SlideElement[];
  playback: boolean;
  sharp: boolean;
}) {
  return (
    <div className="slide__elements">
      {elements.map((el) => (
        <div key={el.id} className={`slide-el slide-el--${el.kind}`} style={elementBoxStyle(el)}>
          <ElementContent el={el} playback={playback} sharp={sharp} />
        </div>
      ))}
    </div>
  );
}
