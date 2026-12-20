import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { Slide } from "../lib/lyrics";
import type { LiveMedia, Media, SlideElement, SlideLayer, SlideStyle } from "../lib/types";
import type { LayerScope } from "../lib/slideLayer";
import { newElementId } from "../lib/slideLayer";
import { SLIDE_FONTS, fontByName } from "../lib/display";
import { toLiveMedia } from "../lib/media";
import { pickAndImportMedia } from "../lib/mediaImport";
import { BackgroundPicker } from "./BackgroundPicker";
import { ElementContent, elementBoxStyle } from "./SlideElements";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { t } from "../lib/i18n";

interface Props {
  /** Judul dialog, mis. "Slide 3 — Votum". */
  title: string;
  slide: Pick<Slide, "text" | "caption" | "layout" | "songTitle" | "songCode">;
  theme: string;
  background: LiveMedia | null;
  textStyle: SlideStyle | null;
  scale: number;
  media: Media[];
  /** Lapisan tersimpan saat dialog dibuka (tanpa media yang dibuka). */
  layer: SlideLayer | null;
  /** Jumlah slide butir ini; pilihan "semua slide butir ini" hanya bila lebih dari satu. */
  slideCount: number;
  onMediaAdded: (media: Media) => void;
  onError: (message: string) => void;
  onSave: (layer: SlideLayer | null, scope: LayerScope) => void;
  onClose: () => void;
}

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

interface Drag {
  id: string;
  handle: Handle | null;
  startX: number;
  startY: number;
  /** Ukuran panggung (px) saat mulai menyeret. */
  width: number;
  height: number;
  origin: SlideElement;
  moved: boolean;
}

/** Jarak tarik ke garis bantu (persen). */
const SNAP = 1.2;

const COLORS = ["#ffffff", "#000000", "#f5c542", "#e2463c", "#2f80ed", "#27ae60", "#0b1a33", "#8e44ad"];

function round(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Menarik tepi/tengah kotak ke tepi/tengah slide bila cukup dekat; mengembalikan garis bantu. */
function snapMove(el: SlideElement, x: number, y: number): { x: number; y: number; guides: { v: number[]; h: number[] } } {
  const guides = { v: [] as number[], h: [] as number[] };
  const snapAxis = (pos: number, size: number, out: number[]): number => {
    for (const line of [0, 50, 100]) {
      for (const [edge, offset] of [
        [pos, 0],
        [pos + size / 2, size / 2],
        [pos + size, size],
      ] as const) {
        if (Math.abs(edge - line) < SNAP) {
          out.push(line);
          return line - offset;
        }
      }
    }
    return pos;
  };
  return { x: snapAxis(x, el.w, guides.v), y: snapAxis(y, el.h, guides.h), guides };
}

function slideTextForBox(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/^#+\s*/, ""))
    .join("\n")
    .trim();
}

/** Editor slide bebas: kotak teks, gambar/GIF/video, dan bentuk diletakkan di mana saja. */
export function FreeSlideEditor(props: Props) {
  const [layer, setLayerState] = useState<SlideLayer>(() => props.layer ?? { hideText: false, elements: [] });
  const layerRef = useRef(layer);
  const setLayer = useCallback((value: SlideLayer) => {
    layerRef.current = value;
    setLayerState(value);
  }, []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scope, setScope] = useState<LayerScope>("slide");
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const history = useRef<{ past: SlideLayer[]; future: SlideLayer[] }>({ past: [], future: [] });
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const selected = layer.elements.find((e) => e.id === selectedId) ?? null;
  const changed = JSON.stringify(layer) !== JSON.stringify(props.layer ?? { hideText: false, elements: [] }) || scope !== "slide";

  /** Perubahan yang bisa diurungkan (Ctrl+Z di dalam editor). */
  const commit = useCallback(
    (next: SlideLayer | ((prev: SlideLayer) => SlideLayer)) => {
      const prev = layerRef.current;
      const value = typeof next === "function" ? next(prev) : next;
      if (value === prev) return;
      history.current.past = [...history.current.past.slice(-99), prev];
      history.current.future = [];
      setLayer(value);
    },
    [setLayer],
  );

  const updateElement = useCallback(
    (id: string, patch: Partial<SlideElement>) =>
      commit((prev) => ({ ...prev, elements: prev.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
    [commit],
  );

  const add = (el: Omit<SlideElement, "id">) => {
    const id = newElementId();
    commit((prev) => ({ ...prev, elements: [...prev.elements, { ...el, id }] }));
    setSelectedId(id);
    return id;
  };

  const addText = () => {
    const id = add({ kind: "text", x: 15, y: 38, w: 70, h: 24, text: t("Teks baru"), size: 8, align: "center", valign: "middle", shadow: true });
    setEditingId(id);
  };

  const addMedia = async () => {
    let item = props.media.find((m) => !m.missing) ?? null;
    if (!item) {
      try {
        item = await pickAndImportMedia();
        if (item) props.onMediaAdded(item);
      } catch (e) {
        props.onError(String(e));
        return;
      }
    }
    if (item) add({ kind: "media", x: 30, y: 22, w: 40, h: 56, mediaId: item.id, fit: "contain" });
  };

  const addShape = (shape: "rect" | "ellipse" | "line") =>
    add(
      shape === "line"
        ? { kind: "shape", shape, x: 20, y: 48, w: 60, h: 4, stroke: "#ffffff", strokeWidth: 0.6 }
        : { kind: "shape", shape, x: 35, y: 30, w: 30, h: 40, fill: "#ffffff", opacity: 0.3, radius: shape === "rect" ? 2 : null },
    );

  /** Teks tata letak tema dipindah ke kotak teks sendiri yang bisa digeser. */
  const textToBox = () => {
    const id = newElementId();
    commit((prev) => ({
      hideText: true,
      elements: [
        ...prev.elements,
        { id, kind: "text", x: 8, y: 15, w: 84, h: 70, text: slideTextForBox(props.slide.text), size: 7, align: "center", valign: "middle", shadow: true },
      ],
    }));
    setSelectedId(id);
  };

  const remove = (id: string) => {
    commit((prev) => ({ ...prev, elements: prev.elements.filter((e) => e.id !== id) }));
    setSelectedId(null);
    setEditingId(null);
  };

  const duplicate = (id: string) => {
    const el = layerRef.current.elements.find((e) => e.id === id);
    if (!el) return;
    const copy = { ...el, id: newElementId(), x: el.x + 3, y: el.y + 3 };
    commit((prev) => ({ ...prev, elements: [...prev.elements, copy] }));
    setSelectedId(copy.id);
  };

  const reorder = (id: string, dir: "front" | "back") =>
    commit((prev) => {
      const el = prev.elements.find((e) => e.id === id);
      if (!el) return prev;
      const rest = prev.elements.filter((e) => e.id !== id);
      return { ...prev, elements: dir === "front" ? [...rest, el] : [el, ...rest] };
    });

  const undo = () => {
    const prev = history.current.past.pop();
    if (!prev) return;
    history.current.future.push(layerRef.current);
    setLayer(prev);
  };
  const redo = () => {
    const next = history.current.future.pop();
    if (!next) return;
    history.current.past.push(layerRef.current);
    setLayer(next);
  };

  // ---- seret & ubah ukuran
  const startDrag = (e: ReactPointerEvent, el: SlideElement, handle: Handle | null) => {
    if (e.button !== 0 || editingId === el.id) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    setSelectedId(el.id);
    drag.current = { id: el.id, handle, startX: e.clientX, startY: e.clientY, width: rect.width, height: rect.height, origin: el, moved: false };
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dx = ((e.clientX - d.startX) / d.width) * 100;
      const dy = ((e.clientY - d.startY) / d.height) * 100;
      if (!d.moved && Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) return;
      const o = d.origin;
      let next: Partial<SlideElement>;
      if (!d.handle) {
        const snapped = e.altKey ? { x: o.x + dx, y: o.y + dy, guides: { v: [], h: [] } } : snapMove(o, o.x + dx, o.y + dy);
        setGuides(snapped.guides);
        next = { x: round(snapped.x), y: round(snapped.y) };
      } else {
        let { x, y, w, h } = o;
        if (d.handle.includes("e")) w = Math.max(1, o.w + dx);
        if (d.handle.includes("s")) h = Math.max(1, o.h + dy);
        if (d.handle.includes("w")) {
          w = Math.max(1, o.w - dx);
          x = o.x + o.w - w;
        }
        if (d.handle.includes("n")) {
          h = Math.max(1, o.h - dy);
          y = o.y + o.h - h;
        }
        // Shift: pertahankan perbandingan sisi (sudut saja).
        if (e.shiftKey && d.handle.length === 2) {
          const ratio = o.h / o.w;
          h = w * ratio;
          if (d.handle.includes("n")) y = o.y + o.h - h;
        }
        next = { x: round(x), y: round(y), w: round(w), h: round(h) };
      }
      if (!d.moved) {
        d.moved = true;
        // Satu langkah urungkan untuk satu seretan.
        commit((prev) => ({ ...prev }));
      }
      const cur = layerRef.current;
      setLayer({ ...cur, elements: cur.elements.map((el) => (el.id === d.id ? { ...el, ...next } : el)) });
    };
    const up = () => {
      drag.current = null;
      setGuides({ v: [], h: [] });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [commit, setLayer]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const typing = (e.target as HTMLElement).closest("input, textarea, select");
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z" && !typing) {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y" && !typing) {
      e.preventDefault();
      e.stopPropagation();
      redo();
      return;
    }
    if (typing || !selected) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(selected.id);
    } else if (mod && e.key.toLowerCase() === "d") {
      e.preventDefault();
      duplicate(selected.id);
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const step = e.shiftKey ? 5 : 0.5;
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      updateElement(selected.id, { x: round(selected.x + dx), y: round(selected.y + dy) });
    } else if (e.key === "Enter" && selected.kind === "text") {
      e.preventDefault();
      setEditingId(selected.id);
    }
  };

  // Media untuk pratinjau di editor.
  const mediaOf = (id: number | null | undefined): LiveMedia | null => {
    const m = id == null ? undefined : props.media.find((x) => x.id === id && !x.missing);
    return m ? toLiveMedia(m) : null;
  };
  const shown = (el: SlideElement): SlideElement => (el.kind === "media" ? { ...el, media: mediaOf(el.mediaId) } : el);

  const save = () => {
    props.onSave(layer.hideText || layer.elements.length ? layer : null, scope);
  };

  return (
    <Modal
      title={t("Editor slide bebas — {title}", { title: props.title })}
      onClose={props.onClose}
      className="free-editor"
      footer={
        <>
          {props.slideCount > 1 && (
            <div className="free-editor__scope" role="radiogroup" aria-label={t("Terapkan ke")}>
              <label>
                <input type="radio" checked={scope === "slide"} onChange={() => setScope("slide")} />
                {t("Slide ini saja")}
              </label>
              <label>
                <input type="radio" checked={scope === "item"} onChange={() => setScope("item")} />
                {t("Semua slide di butir ini ({n})", { n: props.slideCount })}
              </label>
            </div>
          )}
          <span className="spacer" />
          <button type="button" onClick={props.onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={!changed} onClick={save}>
            {t("Simpan")}
          </button>
        </>
      }
    >
      <div className="free-editor__body" onKeyDown={onKeyDown}>
        <div className="free-editor__main">
          <div className="free-editor__toolbar" role="toolbar" aria-label={t("Tambah benda")}>
            <button type="button" onClick={addText} title={t("Tambah kotak teks")}>
              <b>T</b> {t("Teks")}
            </button>
            <button type="button" onClick={() => void addMedia()} title={t("Tambah gambar, GIF, atau video")}>
              🖼 {t("Gambar/Video")}
            </button>
            <button type="button" onClick={() => addShape("rect")} title={t("Tambah kotak")}>
              ▭ {t("Kotak")}
            </button>
            <button type="button" onClick={() => addShape("ellipse")} title={t("Tambah lingkaran")}>
              ◯ {t("Lingkaran")}
            </button>
            <button type="button" onClick={() => addShape("line")} title={t("Tambah garis")}>
              ― {t("Garis")}
            </button>
            <span className="free-editor__sep" />
            <label className="free-editor__check" title={t("Teks tata letak tema tidak ditampilkan; isi slide hanya dari kotak teks sendiri.")}>
              <input
                type="checkbox"
                checked={layer.hideText}
                onChange={(e) => commit((prev) => ({ ...prev, hideText: e.target.checked }))}
              />
              {t("Sembunyikan teks tema")}
            </label>
            {props.slide.text.trim() && (
              <button type="button" onClick={textToBox} title={t("Pindahkan teks slide ke kotak teks yang bisa digeser dan diubah ukurannya")}>
                {t("Jadikan kotak teks")}
              </button>
            )}
            <span className="spacer" />
            <button type="button" onClick={undo} title={t("Urungkan (Ctrl+Z)")} aria-label={t("Urungkan")}>
              ↶
            </button>
            <button type="button" onClick={redo} title={t("Ulangi (Ctrl+Shift+Z)")} aria-label={t("Ulangi")}>
              ↷
            </button>
          </div>
          <div className="free-editor__canvas">
            <SlideRenderer
              theme={props.theme}
              layout={props.slide.layout}
              text={props.slide.text}
              caption={props.slide.caption}
              songTitle={props.slide.songTitle}
              songCode={props.slide.songCode}
              background={props.background}
              textStyle={props.textStyle}
              scale={props.scale}
              layer={{ hideText: layer.hideText, elements: [] }}
              motion
            >
              <div
                className="free-editor__stage"
                ref={stageRef}
                onPointerDown={(e) => {
                  if (e.target === e.currentTarget) {
                    setSelectedId(null);
                    setEditingId(null);
                  }
                }}
              >
                {layer.elements.map((raw) => {
                  const el = shown(raw);
                  const isSelected = el.id === selectedId;
                  return (
                    <div
                      key={el.id}
                      className={`slide-el slide-el--${el.kind} free-el${isSelected ? " is-active" : ""}`}
                      style={elementBoxStyle(el)}
                      onPointerDown={(e) => startDrag(e, el, null)}
                      onDoubleClick={() => el.kind === "text" && setEditingId(el.id)}
                    >
                      {editingId === el.id && el.kind === "text" ? (
                        <InlineText el={el} onChange={(text) => updateElement(el.id, { text })} onDone={() => setEditingId(null)} />
                      ) : (
                        <ElementContent el={el} sharp />
                      )}
                      {isSelected &&
                        editingId !== el.id &&
                        HANDLES.map((h) => (
                          <span key={h} className={`free-el__handle free-el__handle--${h}`} onPointerDown={(e) => startDrag(e, el, h)} />
                        ))}
                    </div>
                  );
                })}
                {guides.v.map((v) => (
                  <span key={`v${v}`} className="free-editor__guide free-editor__guide--v" style={{ left: `${v}%` }} />
                ))}
                {guides.h.map((h) => (
                  <span key={`h${h}`} className="free-editor__guide free-editor__guide--h" style={{ top: `${h}%` }} />
                ))}
              </div>
            </SlideRenderer>
          </div>
          <small className="hint">
            {t(
              "Seret untuk memindah, tarik titik sudut untuk mengubah ukuran (Shift = tetap proporsional, Alt = tanpa garis bantu). Klik dua kali kotak teks untuk mengetik. Delete = hapus, Ctrl+D = gandakan, panah = geser.",
            )}
          </small>
        </div>
        <aside className="free-editor__panel">
          {selected ? (
            <ElementPanel
              el={selected}
              media={props.media}
              onChange={(patch) => updateElement(selected.id, patch)}
              onRemove={() => remove(selected.id)}
              onDuplicate={() => duplicate(selected.id)}
              onFront={() => reorder(selected.id, "front")}
              onBack={() => reorder(selected.id, "back")}
              onAddMedia={async () => {
                try {
                  const added = await pickAndImportMedia();
                  if (!added) return;
                  props.onMediaAdded(added);
                  updateElement(selected.id, { mediaId: added.id });
                } catch (e) {
                  props.onError(String(e));
                }
              }}
            />
          ) : (
            <div className="free-editor__empty">
              <p>{t("Pilih benda di slide untuk mengubahnya, atau tambahkan teks, gambar/video, dan bentuk dari bilah di atas.")}</p>
              {layer.elements.length > 0 && (
                <ul className="free-editor__list">
                  {[...layer.elements].reverse().map((el) => (
                    <li key={el.id}>
                      <button type="button" onClick={() => setSelectedId(el.id)}>
                        {elementName(el)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {(layer.elements.length > 0 || layer.hideText) && (
                <button type="button" className="danger" onClick={() => commit({ hideText: false, elements: [] })}>
                  {t("Hapus semua benda")}
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </Modal>
  );
}

function elementName(el: SlideElement): string {
  if (el.kind === "text") return `T · ${(el.text ?? "").split("\n")[0].slice(0, 30) || t("Teks")}`;
  if (el.kind === "media") return `🖼 ${t("Gambar/Video")}`;
  return el.shape === "line" ? `― ${t("Garis")}` : el.shape === "ellipse" ? `◯ ${t("Lingkaran")}` : `▭ ${t("Kotak")}`;
}

/** Mengetik langsung di dalam kotak teks (klik dua kali). */
function InlineText({ el, onChange, onDone }: { el: SlideElement; onChange: (text: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.focus();
    node.select();
  }, []);
  const style: CSSProperties = {
    fontSize: `${el.size ?? 8}cqh`,
    fontFamily: fontByName(el.font)?.family,
    color: el.color ?? undefined,
    fontWeight: el.bold ? 700 : undefined,
    fontStyle: el.italic ? "italic" : undefined,
    textAlign: el.align ?? "center",
  };
  return (
    <textarea
      ref={ref}
      className="free-el__input"
      style={style}
      value={el.text ?? ""}
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onDone}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onDone();
      }}
    />
  );
}

export function ColorField({
  label,
  value,
  onChange,
  noneLabel,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  /** Pilihan tanpa warna, mis. "Ikut tema" atau "Tanpa isi". */
  noneLabel: string;
}) {
  return (
    <div className="field free-color">
      <span>{label}</span>
      <div className="free-color__row">
        <button type="button" className={!value ? "free-color__none is-active" : "free-color__none"} onClick={() => onChange(null)}>
          {noneLabel}
        </button>
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={value === c ? "free-color__swatch is-active" : "free-color__swatch"}
            style={{ background: c }}
            onClick={() => onChange(c)}
            aria-label={c}
            title={c}
          />
        ))}
        <input type="color" value={value ?? "#ffffff"} onChange={(e) => onChange(e.target.value)} aria-label={label} />
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="free-num">
      <span>{label}</span>
      <input
        type="number"
        value={Number.isFinite(value) ? round(value) : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
        }}
      />
    </label>
  );
}

function ElementPanel({
  el,
  media,
  onChange,
  onRemove,
  onDuplicate,
  onFront,
  onBack,
  onAddMedia,
}: {
  el: SlideElement;
  media: Media[];
  onChange: (patch: Partial<SlideElement>) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onFront: () => void;
  onBack: () => void;
  onAddMedia: () => void;
}) {
  const isText = el.kind === "text";
  const isMedia = el.kind === "media";
  const isLine = el.kind === "shape" && el.shape === "line";
  return (
    <div className="free-panel">
      <div className="free-panel__actions">
        <button type="button" onClick={onFront} title={t("Bawa ke depan")}>
          {t("Ke depan")}
        </button>
        <button type="button" onClick={onBack} title={t("Kirim ke belakang")}>
          {t("Ke belakang")}
        </button>
        <button type="button" onClick={onDuplicate} title={t("Gandakan (Ctrl+D)")}>
          {t("Gandakan")}
        </button>
        <button type="button" className="danger" onClick={onRemove} title={t("Hapus (Delete)")}>
          {t("Hapus")}
        </button>
      </div>

      {isText && (
        <>
          <label className="field">
            {t("Teks")}
            <textarea rows={4} value={el.text ?? ""} spellCheck={false} onChange={(e) => onChange({ text: e.target.value })} />
          </label>
          <label className="field">
            {t("Jenis huruf")}
            <select value={el.font ?? ""} onChange={(e) => onChange({ font: e.target.value || null })}>
              <option value="">{t("Ikut tema")}</option>
              {SLIDE_FONTS.map((f) => (
                <option key={f.name} value={f.name} style={{ fontFamily: f.family }}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="free-range">
            <span>
              {t("Ukuran huruf")} <output>{(el.size ?? 8).toFixed(1)}</output>
            </span>
            <input type="range" min={2} max={30} step={0.5} value={el.size ?? 8} onChange={(e) => onChange({ size: Number(e.target.value) })} />
          </label>
          <div className="free-panel__row">
            <button type="button" className={el.bold ? "is-active" : ""} aria-pressed={!!el.bold} onClick={() => onChange({ bold: !el.bold })}>
              <b>B</b>
            </button>
            <button type="button" className={el.italic ? "is-active" : ""} aria-pressed={!!el.italic} onClick={() => onChange({ italic: !el.italic })}>
              <i>I</i>
            </button>
            <span className="free-panel__gap" />
            {(["left", "center", "right"] as const).map((a) => (
              <button
                key={a}
                type="button"
                className={(el.align ?? "center") === a ? "is-active" : ""}
                onClick={() => onChange({ align: a })}
                title={t(a === "left" ? "Rata kiri" : a === "center" ? "Rata tengah" : "Rata kanan")}
              >
                {a === "left" ? "⇤" : a === "center" ? "↔" : "⇥"}
              </button>
            ))}
            <span className="free-panel__gap" />
            {(["top", "middle", "bottom"] as const).map((a) => (
              <button
                key={a}
                type="button"
                className={(el.valign ?? "middle") === a ? "is-active" : ""}
                onClick={() => onChange({ valign: a })}
                title={t(a === "top" ? "Rata atas" : a === "middle" ? "Tengah tegak" : "Rata bawah")}
              >
                {a === "top" ? "⤒" : a === "middle" ? "↕" : "⤓"}
              </button>
            ))}
          </div>
          <ColorField label={t("Warna teks")} value={el.color} noneLabel={t("Ikut tema")} onChange={(color) => onChange({ color })} />
          <label className="free-check">
            <input type="checkbox" checked={!!el.shadow} onChange={(e) => onChange({ shadow: e.target.checked })} />
            {t("Bayangan teks")}
          </label>
        </>
      )}

      {isMedia && (
        <>
          <div className="field">
            <span>{t("Gambar, GIF, atau video")}</span>
            <BackgroundPicker media={media} value={el.mediaId ?? null} onChange={(id) => id != null && onChange({ mediaId: id })} onAdd={onAddMedia} />
          </div>
          <div className="segmented" role="radiogroup" aria-label={t("Isi kotak")}>
            {(
              [
                ["contain", t("Utuh")],
                ["cover", t("Penuh (terpotong)")],
              ] as const
            ).map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={(el.fit ?? "contain") === value} className={(el.fit ?? "contain") === value ? "is-active" : ""} onClick={() => onChange({ fit: value })}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}

      {el.kind === "shape" && (
        <div className="segmented" role="radiogroup" aria-label={t("Bentuk")}>
          {(
            [
              ["rect", t("Kotak")],
              ["ellipse", t("Lingkaran")],
              ["line", t("Garis")],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={el.shape === value} className={el.shape === value ? "is-active" : ""} onClick={() => onChange({ shape: value })}>
              {label}
            </button>
          ))}
        </div>
      )}

      {!isMedia && !isLine && (
        <ColorField label={isText ? t("Latar kotak") : t("Warna isi")} value={el.fill} noneLabel={t("Tanpa")} onChange={(fill) => onChange({ fill })} />
      )}
      {!isMedia && (
        <>
          <ColorField label={isLine ? t("Warna garis") : t("Warna tepi")} value={el.stroke} noneLabel={t("Tanpa")} onChange={(stroke) => onChange({ stroke })} />
          <label className="free-range">
            <span>
              {isLine ? t("Tebal garis") : t("Tebal tepi")} <output>{(el.strokeWidth ?? 0).toFixed(1)}</output>
            </span>
            <input type="range" min={0} max={5} step={0.1} value={el.strokeWidth ?? 0} onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })} />
          </label>
        </>
      )}
      {!isLine && el.shape !== "ellipse" && (
        <label className="free-range">
          <span>
            {t("Sudut membulat")} <output>{(el.radius ?? 0).toFixed(1)}</output>
          </span>
          <input type="range" min={0} max={30} step={0.5} value={el.radius ?? 0} onChange={(e) => onChange({ radius: Number(e.target.value) || null })} />
        </label>
      )}
      <label className="free-range">
        <span>
          {t("Keburaman")} <output>{Math.round((el.opacity ?? 1) * 100)}%</output>
        </span>
        <input type="range" min={5} max={100} step={1} value={Math.round((el.opacity ?? 1) * 100)} onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })} />
      </label>
      <label className="free-range">
        <span>
          {t("Putar")} <output>{Math.round(el.rotate ?? 0)}°</output>
        </span>
        <input type="range" min={-180} max={180} step={1} value={el.rotate ?? 0} onChange={(e) => onChange({ rotate: Number(e.target.value) })} />
      </label>
      <div className="free-panel__grid">
        <NumberField label="X %" value={el.x} min={-50} max={150} step={0.5} onChange={(x) => onChange({ x })} />
        <NumberField label="Y %" value={el.y} min={-50} max={150} step={0.5} onChange={(y) => onChange({ y })} />
        <NumberField label={t("Lebar %")} value={el.w} min={1} max={200} step={0.5} onChange={(w) => onChange({ w })} />
        <NumberField label={t("Tinggi %")} value={el.h} min={1} max={200} step={0.5} onChange={(h) => onChange({ h })} />
      </div>
      <div className="free-panel__row">
        <button type="button" onClick={() => onChange({ x: round(50 - el.w / 2) })}>
          {t("Tengah mendatar")}
        </button>
        <button type="button" onClick={() => onChange({ y: round(50 - el.h / 2) })}>
          {t("Tengah tegak")}
        </button>
        {isMedia && (
          <button type="button" onClick={() => onChange({ x: 0, y: 0, w: 100, h: 100 })}>
            {t("Penuhi slide")}
          </button>
        )}
      </div>
    </div>
  );
}
