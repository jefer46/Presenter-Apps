import type { CSSProperties } from "react";
import type { SlideElement } from "../lib/types";
import { fontByName } from "../lib/display";
import { RichText } from "./RichText";
import { splitRole } from "../lib/roles";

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

/** Garis tepi huruf: digambar di belakang isi huruf agar huruf tidak menipis. */
export function outlineStyle(el: Pick<SlideElement, "outline" | "outlineWidth">): CSSProperties {
  const w = el.outlineWidth ?? 0;
  if (!el.outline || w <= 0) return {};
  return { WebkitTextStroke: `${w * 2}cqh ${el.outline}`, paintOrder: "stroke fill" } as CSSProperties;
}

const JUSTIFY = { top: "flex-start", middle: "safe center", bottom: "safe flex-end" } as const;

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
    textDecorationLine: el.underline ? "underline" : undefined,
    textShadow: el.shadow ? undefined : "none",
    ...outlineStyle(el),
  };
  return (
    <div className="slide-el__text" style={style}>
      <div>
        {(el.text ?? "").split("\n").map((line, i) => {
          // "P: …" di kotak teks sendiri memakai tanda berwarna yang sama dengan teks tema.
          const role = splitRole(line);
          const text = role ? role.text : line;
          return (
            <div key={i} className="slide-el__line-text">
              {role && <span className={`slide__role slide__role--${role.kind}`}>{role.role}</span>}
              {text || role ? <RichText text={text} /> : "\u00a0"}
            </div>
          );
        })}
      </div>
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

/** Bentuk poligon sebagai clip-path CSS; undefined untuk kotak/lingkaran/garis. */
export function shapeClip(shape: SlideElement["shape"]): string | undefined {
  switch (shape) {
    case "triangle":
      return "polygon(50% 0, 100% 100%, 0 100%)";
    case "diamond":
      return "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)";
    case "arrow":
      return "polygon(0 32%, 62% 32%, 62% 8%, 100% 50%, 62% 92%, 62% 68%, 0 68%)";
    case "star":
      return "polygon(50% 0, 61.8% 35.4%, 100% 38.2%, 69.1% 61.8%, 80.9% 100%, 50% 76.4%, 19.1% 100%, 30.9% 61.8%, 0 38.2%, 38.2% 35.4%)";
    default:
      return undefined;
  }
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
  const clip = shapeClip(el.shape);
  if (clip) {
    // Tepi tidak bisa mengikuti poligon: dipakai sebagai warna isi bila tanpa isi.
    style.clipPath = clip;
    style.border = undefined;
    style.borderRadius = undefined;
    if (!el.fill && el.stroke) style.background = el.stroke;
  }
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
