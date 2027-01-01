import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { Slide } from "../lib/lyrics";
import type { LiveMedia, Media, SlideElement, SlideLayer, SlideStyle } from "../lib/types";
import type { LayerScope } from "../lib/slideLayer";
import { newElementId } from "../lib/slideLayer";
import { SLIDE_FONTS, effectiveOutline, fontByName } from "../lib/display";
import { toLiveMedia } from "../lib/media";
import { pickAndImportMedia } from "../lib/mediaImport";
import { BackgroundPicker } from "./BackgroundPicker";
import { ElementContent, elementBoxStyle, shapeClip } from "./SlideElements";
import { Icon, type IconName } from "./Icon";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";
import { RichTextEditor } from "./RichTextEditor";
import { stripInline } from "../lib/richText";
import { placeTemplate, resolveDesign, resolveTemplate, templateElements } from "../lib/slideDesign";
import { DesignFields } from "./DesignFields";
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
  editOnClick?: boolean;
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

/** Teks slide untuk kotak teks: judul "# X" menjadi tebal; format lain tetap. */
function slideTextForBox(text: string): string {
  return text
    .split("\n")
    .map((l) => {
      const m = /^#+\s*(.*)$/.exec(l);
      return m ? (m[1].trim() ? `**${m[1].trim()}**` : "") : l;
    })
    .join("\n")
    .trim();
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Letak teks tema dan ukuran hurufnya (persen/cqh panggung), dibaca dari slide yang tergambar. */
function measureThemeText(
  stage: HTMLElement | null,
  selector = ":scope > .slide__text, :scope > .slide__cover, :scope > .tpl",
): (Box & { size: number; align: "left" | "center" | "right" }) | null {
  const slide = stage?.closest(".slide");
  const node = slide?.querySelector<HTMLElement>(selector);
  if (!stage || !node) return null;
  const s = stage.getBoundingClientRect();
  if (!s.width || !s.height) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  let fontPx = 0;
  // Batas tulisan sebenarnya (bukan kotak penuh), dan huruf terbesar di dalamnya.
  for (const child of Array.from(node.querySelectorAll<HTMLElement>("*")).concat(node)) {
    if (child.children.length && child !== node) continue;
    const r = child.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    left = Math.min(left, r.left);
    top = Math.min(top, r.top);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
    fontPx = Math.max(fontPx, parseFloat(getComputedStyle(child).fontSize) || 0);
  }
  if (!Number.isFinite(left)) return null;
  const pad = 2;
  const x = Math.max(0, ((left - s.left) / s.width) * 100 - pad);
  const y = Math.max(0, ((top - s.top) / s.height) * 100 - pad);
  const w = Math.min(100 - x, ((right - left) / s.width) * 100 + pad * 2);
  const h = Math.min(100 - y, ((bottom - top) / s.height) * 100 + pad * 2);
  const ta = getComputedStyle(node).textAlign;
  const align = ta === "left" || ta === "start" ? "left" : ta === "right" || ta === "end" ? "right" : "center";
  return {
    x: round(x),
    y: round(y),
    w: round(w),
    h: round(h),
    // Sedikit lebih kecil: penanda P:/J: menjadi teks biasa yang lebih lebar dari kotaknya.
    size: round(((fontPx || s.height * 0.07) / s.height) * 100 * 0.9),
    align,
  };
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
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scope, setScope] = useState<LayerScope>("slide");
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  // Letak teks tema di kanvas: bisa diklik untuk langsung diedit.
  const [themeBox, setThemeBox] = useState<Box | null>(null);
  const history = useRef<{ past: SlideLayer[]; future: SlideLayer[] }>({ past: [], future: [] });
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  // Skala tampilan kanvas: "fit" = seluruh slide muat di layar, atau persen lebar kanvas.
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const canvasRef = useRef<HTMLDivElement>(null);
  const [fitPct, setFitPct] = useState(100);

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
    // Kotak kosong: langsung diketik di slide; dibuang lagi bila tetap kosong.
    const id = add({ kind: "text", x: 15, y: 38, w: 70, h: 24, text: "", size: 8, align: "center", valign: "middle", shadow: true });
    setEditingId(id);
  };

  // Gambar/video baru hanya ditambahkan setelah pengguna memilih (dari pustaka atau file).
  const addMediaById = (mediaId: number) => add({ kind: "media", x: 30, y: 22, w: 40, h: 56, mediaId, fit: "contain" });
  const addMediaFromFile = async () => {
    try {
      const item = await pickAndImportMedia();
      if (!item) return;
      props.onMediaAdded(item);
      addMediaById(item.id);
    } catch (e) {
      props.onError(String(e));
    }
  };

  const addShape = (shape: NonNullable<SlideElement["shape"]>, rounded?: boolean) =>
    add(
      shape === "line"
        ? { kind: "shape", shape, x: 20, y: 48, w: 60, h: 4, stroke: "#ffffff", strokeWidth: 0.6 }
        : {
            kind: "shape",
            shape,
            x: 35,
            y: 30,
            w: 30,
            h: 40,
            fill: "#ffffff",
            opacity: 0.35,
            radius: shape === "rect" ? (rounded ? 6 : null) : null,
          },
    );

  /**
   * Teks tata letak tema dipindah ke kotak teks sendiri yang bisa diketik,
   * digeser, dan diubah ukurannya, di tempat dan ukuran huruf yang sama.
   */
  const textToBox = (edit = false) => {
    // Template: setiap isian (judul, ayat, tema, …) menjadi kotak teks sendiri di tempatnya.
    const tpl = resolveTemplate(resolveDesign(props.textStyle, layerRef.current).template, props.slide);
    if (tpl && !tpl.plain) {
      const boxes = templateElements(
        placeTemplate(tpl, props.slide, { scale: props.scale * (props.textStyle?.size ?? 1), font: props.textStyle?.font }),
        newElementId,
      );
      commit((prev) => ({ ...prev, hideText: true, elements: [...prev.elements, ...boxes] }));
      setSelectedId(boxes[0]?.id ?? null);
      return;
    }
    const id = newElementId();
    const at = measureThemeText(stageRef.current);
    const style = props.textStyle;
    const outline = effectiveOutline(style);
    // Garis tepi teks tema ikut terbawa: tebal elemen dalam cqh (setengah garis yang terlihat).
    const stroke = (size: number) =>
      outline ? { outline: outline.color, outlineWidth: Math.round(size * outline.width) / 100 } : {};
    // Keterangan (tanggal sampul, nama ayat) ikut tersembunyi: jadikan kotak teks sendiri.
    const caption = props.slide.caption?.trim();
    const capAt = caption ? measureThemeText(stageRef.current, ":scope > .slide__caption") : null;
    const captionBox: SlideElement[] =
      caption && capAt
        ? [
            {
              id: newElementId(),
              kind: "text",
              x: capAt.x,
              y: capAt.y,
              w: capAt.w,
              h: capAt.h,
              text: caption,
              size: round(capAt.size / 0.9),
              font: style?.font ?? null,
              color: style?.color ?? null,
              ...stroke(capAt.size),
              align: capAt.align,
              valign: "middle",
              shadow: true,
            },
          ]
        : [];
    commit((prev) => ({
      ...prev,
      hideText: true,
      elements: [
        ...prev.elements,
        ...captionBox,
        {
          id,
          kind: "text",
          x: at?.x ?? 8,
          y: at?.y ?? 15,
          w: at?.w ?? 84,
          h: at?.h ?? 70,
          text: slideTextForBox(props.slide.text),
          size: at?.size ?? 7,
          font: style?.font ?? null,
          color: style?.color ?? null,
          ...stroke(at?.size ?? 7),
          align: at?.align ?? "center",
          valign: "middle",
          shadow: true,
        },
      ],
    }));
    setSelectedId(id);
    if (edit) setEditingId(id);
  };

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || layer.hideText || !props.slide.text.trim()) {
      setThemeBox(null);
      return;
    }
    const update = () => {
      const m = measureThemeText(stage);
      const c = measureThemeText(stage, ":scope > .slide__caption");
      if (!m) return setThemeBox(null);
      if (!c) return setThemeBox({ x: m.x, y: m.y, w: m.w, h: m.h });
      // Kotak klik mencakup teks dan keterangannya (mis. tanggal di sampul).
      const x = Math.min(m.x, c.x);
      const y = Math.min(m.y, c.y);
      setThemeBox({ x, y, w: Math.max(m.x + m.w, c.x + c.w) - x, h: Math.max(m.y + m.h, c.y + c.h) - y });
    };
    update();
    // Huruf web bisa selesai dimuat setelah slide tergambar.
    const timer = window.setTimeout(update, 300);
    const ro = new ResizeObserver(update);
    ro.observe(stage);
    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
    };
  }, [layer.hideText, props.slide.text, props.textStyle, props.theme, props.scale, layer.design]);

  const remove = (id: string) => {
    commit((prev) => ({ ...prev, elements: prev.elements.filter((e) => e.id !== id) }));
    setSelectedId(null);
    setEditingId(null);
  };

  // Kotak teks yang selesai diketik tapi tetap kosong dibuang (klik di luar, Esc, pilih benda lain).
  const lastEditing = useRef<string | null>(null);
  useEffect(() => {
    const prev = lastEditing.current;
    lastEditing.current = editingId;
    if (!prev || prev === editingId) return;
    const el = layerRef.current.elements.find((x) => x.id === prev);
    if (el?.kind !== "text" || (el.text ?? "").replace(/\u200b/g, "").trim()) return;
    commit((cur) => ({ ...cur, elements: cur.elements.filter((x) => x.id !== prev) }));
    setSelectedId((id) => (id === prev ? null : id));
  }, [editingId, commit]);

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

  /** Pindah ke urutan lapisan tertentu (0 = paling belakang). */
  const moveTo = (id: string, index: number) =>
    commit((prev) => {
      const from = prev.elements.findIndex((e) => e.id === id);
      if (from < 0) return prev;
      const to = Math.max(0, Math.min(prev.elements.length - 1, index));
      if (to === from) return prev;
      const list = [...prev.elements];
      const [el] = list.splice(from, 1);
      list.splice(to, 0, el);
      return { ...prev, elements: list };
    });
  const moveBy = (id: string, delta: number) => {
    const i = layerRef.current.elements.findIndex((e) => e.id === id);
    if (i >= 0) moveTo(id, i + delta);
  };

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
    const wasSelected = selectedIdRef.current === el.id;
    setSelectedId(el.id);
    drag.current = {
      id: el.id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      width: rect.width,
      height: rect.height,
      origin: el,
      moved: false,
      // Klik (tanpa seret) pada kotak teks yang sudah terpilih: langsung ketik di slide.
      editOnClick: wasSelected && !handle && el.kind === "text",
    };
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
      const d = drag.current;
      if (d && !d.moved && d.editOnClick) setEditingId(d.id);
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

  const onKeyDown = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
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
  // Tombol keyboard ditangkap di jendela (bukan hanya saat fokus di dalam dialog),
  // sehingga Delete langsung menghapus benda yang baru diklik.
  const keyRef = useRef(onKeyDown);
  keyRef.current = onKeyDown;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const before = e.defaultPrevented;
      keyRef.current(e);
      if (!before && e.defaultPrevented) e.stopPropagation();
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, []);

  // Skala "pas": selebar mungkin tanpa slide melewati tinggi layar.
  useLayoutEffect(() => {
    const box = canvasRef.current;
    if (!box) return;
    const update = () => {
      const slide = box.querySelector<HTMLElement>(":scope .slide");
      const width = box.clientWidth - 20;
      if (!slide || width <= 0) return;
      const ratio = slide.offsetWidth / Math.max(1, slide.offsetHeight) || 16 / 9;
      const top = box.getBoundingClientRect().top;
      // Sisakan ruang untuk tips dan tombol Simpan di bawah.
      const room = Math.max(160, window.innerHeight - top - 150);
      setFitPct(Math.max(10, Math.min(100, Math.floor(((room * ratio) / width) * 100))));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(box);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  const zoomPct = zoom === "fit" ? fitPct : zoom;

  // Seret baris lapisan untuk mengubah urutan (memakai pointer, bukan drag HTML).
  const layerListRef = useRef<HTMLUListElement>(null);
  const [layerDrag, setLayerDrag] = useState<{ id: string; over: number } | null>(null);
  const layerDropIndex = (clientY: number): number => {
    const rows = [...(layerListRef.current?.querySelectorAll<HTMLElement>("[data-layer-row]") ?? [])];
    let pos = rows.length;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        pos = i;
        break;
      }
    }
    return pos;
  };
  const startLayerDrag = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setSelectedId(id);
    const startY = e.clientY;
    let active = false;
    const move = (ev: PointerEvent) => {
      if (!active && Math.abs(ev.clientY - startY) < 4) return;
      active = true;
      setLayerDrag({ id, over: layerDropIndex(ev.clientY) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setLayerDrag(null);
      if (!active) return;
      // Baris tampil terbalik (atas = paling depan): ubah posisi baris ke urutan lapisan.
      const n = layerRef.current.elements.length;
      const rowFrom = n - 1 - layerRef.current.elements.findIndex((x) => x.id === id);
      let row = layerDropIndex(ev.clientY);
      if (row > rowFrom) row -= 1;
      moveTo(id, n - 1 - Math.min(row, n - 1));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // Media untuk pratinjau di editor.
  const mediaOf = (id: number | null | undefined): LiveMedia | null => {
    const m = id == null ? undefined : props.media.find((x) => x.id === id && !x.missing);
    return m ? toLiveMedia(m) : null;
  };
  const shown = (el: SlideElement): SlideElement => (el.kind === "media" ? { ...el, media: mediaOf(el.mediaId) } : el);

  const save = () => {
    props.onSave(layer.hideText || layer.elements.length || layer.design ? layer : null, scope);
  };

  const hasThemeText = !!props.slide.text.trim();
  const selectedLabel = selected ? elementName(selected) : null;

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
      <div className="free-editor__body">
        <div className="free-editor__main">
          <div className="free-editor__toolbar" role="toolbar" aria-label={t("Tambah benda")}>
            <span className="free-editor__group-label">{t("Sisipkan")}</span>
            <ToolButton icon="text" label={t("Teks")} title={t("Tambah kotak teks")} onClick={addText} />
            <MediaMenu media={props.media} onPick={addMediaById} onAddFile={() => void addMediaFromFile()} />
            <ShapeMenu onPick={addShape} />
            <span className="free-editor__sep" />
            {hasThemeText && !layer.hideText && (
              <ToolButton
                icon="edit"
                label={t("Edit teks slide")}
                title={t("Pindahkan teks slide ke kotak teks yang bisa diketik, digeser, dan diubah ukurannya")}
                onClick={() => textToBox(true)}
                accent
              />
            )}
            <ToolButton
              icon={layer.hideText ? "eyeOff" : "eye"}
              label={layer.hideText ? t("Teks tema disembunyikan") : t("Teks tema tampil")}
              title={t("Teks tata letak tema tidak ditampilkan; isi slide hanya dari kotak teks sendiri.")}
              active={layer.hideText}
              onClick={() => commit((prev) => ({ ...prev, hideText: !prev.hideText }))}
            />
            <span className="spacer" />
            <label className="free-zoom" title={t("Skala tampilan slide di editor (tidak mengubah slide)")}>
              <Icon name="zoom" size={15} />
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={zoomPct}
                aria-label={t("Skala tampilan")}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
              <output>{zoomPct}%</output>
            </label>
            <button
              type="button"
              className={zoom === "fit" ? "tool-btn is-active" : "tool-btn"}
              title={t("Seluruh slide muat di layar")}
              onClick={() => setZoom("fit")}
            >
              <span>{t("Pas")}</span>
            </button>
            <span className="free-editor__sep" />
            <ToolButton icon="undo" title={t("Urungkan (Ctrl+Z)")} onClick={undo} />
            <ToolButton icon="redo" title={t("Ulangi (Ctrl+Shift+Z)")} onClick={redo} />
          </div>
          <FormatBar
            el={selected}
            onChange={(patch) => selected && updateElement(selected.id, patch)}
            onReplaceMedia={async () => {
              if (!selected) return;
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
          <div className="free-editor__canvas" ref={canvasRef}>
            <div className="free-editor__zoom" style={{ width: `${zoomPct}%` }}>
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
              layer={{ hideText: layer.hideText, elements: [], design: layer.design }}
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
                {themeBox && (
                  <button
                    type="button"
                    className="free-editor__theme-text"
                    style={elementBoxStyle(themeBox)}
                    title={t("Klik untuk mengedit teks ini")}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => textToBox(true)}
                  >
                    <span>
                      <Icon name="edit" size={12} /> {t("Klik untuk mengedit teks")}
                    </span>
                  </button>
                )}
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
                        <InlineText
                          el={el}
                          onChange={(text) => updateElement(el.id, { text })}
                          onDone={() => setEditingId(null)}
                        />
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
          </div>
          <p className="free-editor__tips">
            <kbd>{t("Klik")}</kbd> {t("pilih")} · <kbd>{t("Klik lagi")}</kbd> {t("ketik")} · <kbd>{t("Seret")}</kbd> {t("pindah")} ·{" "}
            <kbd>Shift</kbd> {t("proporsional")} · <kbd>Alt</kbd> {t("tanpa garis bantu")} · <kbd>Ctrl+B/I/U</kbd> {t("format")} · <kbd>Del</kbd>{" "}
            {t("hapus")} · <kbd>Ctrl+D</kbd> {t("gandakan")} · <kbd>←↑→↓</kbd> {t("geser")}
          </p>
        </div>
        <aside className="free-editor__panel">
          <section className="free-section">
            <h4>
              <Icon name="image" size={14} /> {t("Template dan warna")}
            </h4>
            <DesignFields
              value={layer.design}
              inherited={props.textStyle?.design}
              onChange={(design) => commit((prev) => ({ ...prev, design }))}
              layout={props.slide.layout}
              parts={props.slide.songTitle ? ["template", "roles", "song"] : ["template", "roles"]}
              onError={props.onError}
            />
          </section>
          <section className="free-section">
            <h4>
              <Icon name="layers" size={14} /> {t("Lapisan (Layer)")}
            </h4>
            {layer.elements.length === 0 && !hasThemeText ? (
              <p className="free-section__empty">{t("Belum ada lapisan. Tambahkan dari bilah Sisipkan di atas.")}</p>
            ) : (
              <ul className={layerDrag ? "free-editor__list free-layers is-dragging" : "free-editor__list free-layers"} ref={layerListRef}>
                {[...layer.elements].reverse().map((el, row, rows) => {
                  const index = rows.length - 1 - row;
                  return (
                    <li
                      key={el.id}
                      data-layer-row
                      className={[
                        layerDrag?.id === el.id && "is-drag-source",
                        layerDrag && layerDrag.over === row && "is-drop-before",
                        layerDrag && row === rows.length - 1 && layerDrag.over === rows.length && "is-drop-after",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span
                        className="free-layers__grip"
                        title={t("Seret untuk mengubah urutan lapisan")}
                        onPointerDown={(e) => startLayerDrag(e, el.id)}
                      >
                        <Icon name="grip" size={14} />
                      </span>
                      <button
                        type="button"
                        className={el.id === selectedId ? "is-active" : undefined}
                        onClick={() => setSelectedId(el.id)}
                        onDoubleClick={() => el.kind === "text" && setEditingId(el.id)}
                      >
                        <Icon name={el.kind === "text" ? "text" : el.kind === "media" ? "image" : shapeIcon(el.shape)} size={14} />
                        <span>{elementName(el)}</span>
                      </button>
                      <span className="free-layers__tools">
                        <button
                          type="button"
                          title={t("Naikkan lapisan (ke depan)")}
                          aria-label={t("Naikkan lapisan (ke depan)")}
                          disabled={index === rows.length - 1}
                          onClick={() => moveBy(el.id, 1)}
                        >
                          <Icon name="up" size={13} />
                        </button>
                        <button
                          type="button"
                          title={t("Turunkan lapisan (ke belakang)")}
                          aria-label={t("Turunkan lapisan (ke belakang)")}
                          disabled={index === 0}
                          onClick={() => moveBy(el.id, -1)}
                        >
                          <Icon name="down" size={13} />
                        </button>
                        <button type="button" title={t("Hapus (Delete)")} aria-label={t("Hapus (Delete)")} onClick={() => remove(el.id)}>
                          <Icon name="trash" size={13} />
                        </button>
                      </span>
                    </li>
                  );
                })}
                {hasThemeText && (
                  <li className="free-layers__theme">
                    <button
                      type="button"
                      className="free-editor__theme-row"
                      onClick={() => (layer.hideText ? commit((prev) => ({ ...prev, hideText: false })) : textToBox(true))}
                      title={layer.hideText ? t("Tampilkan lagi teks tema") : t("Klik untuk mengedit teks ini")}
                    >
                      <Icon name={layer.hideText ? "eyeOff" : "edit"} size={14} />
                      <span>{layer.hideText ? t("Teks tema (disembunyikan)") : t("Teks tema — klik untuk mengedit")}</span>
                    </button>
                  </li>
                )}
              </ul>
            )}
            {(layer.elements.length > 0 || layer.hideText) && (
              <button type="button" className="linklike danger-text" onClick={() => commit((prev) => ({ ...prev, hideText: false, elements: [] }))}>
                {t("Hapus semua lapisan")}
              </button>
            )}
          </section>
          {selected ? (
            <ElementPanel
              key={selected.id}
              el={selected}
              title={selectedLabel ?? ""}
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
            <section className="free-section free-section--hint">
              <Icon name="move" size={22} />
              <p>{t("Pilih benda di slide untuk mengatur huruf, warna, garis tepi, posisi, dan lainnya.")}</p>
            </section>
          )}
        </aside>
      </div>
    </Modal>
  );
}

function elementName(el: SlideElement): string {
  if (el.kind === "text") return stripInline((el.text ?? "").split("\n")[0]).slice(0, 40) || t("Teks");
  if (el.kind === "media") return t("Gambar/Video");
  const shape = SHAPES.find((s) => s.shape === el.shape && (s.shape !== "rect" || !!s.rounded === !!el.radius));
  return t(shape?.label ?? "Bentuk");
}

/** Mengetik langsung di dalam kotak teks (klik dua kali), dengan format tanpa simbol. */
function InlineText({ el, onChange, onDone }: { el: SlideElement; onChange: (text: string) => void; onDone: () => void }) {
  const style: CSSProperties = {
    fontSize: `${el.size ?? 8}cqh`,
    fontFamily: fontByName(el.font)?.family,
    color: el.color ?? undefined,
    fontWeight: el.bold ? 700 : undefined,
    fontStyle: el.italic ? "italic" : undefined,
    textAlign: el.align ?? "center",
    justifyContent: el.valign === "top" ? "flex-start" : el.valign === "bottom" ? "safe flex-end" : "safe center",
    minHeight: 0,
  };
  return (
    <div className="free-el__input" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <RichTextEditor
        ariaLabel={t("Teks")}
        value={el.text ?? ""}
        onChange={onChange}
        placeholder={t("Ketik teks di sini…")}
        toolbar={false}
        className="rte--inline"
        areaStyle={style}
        rows={1}
        autoFocus
        selectAll
        onBlur={onDone}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") onDone();
        }}
      />
    </div>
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

function shapeIcon(shape: SlideElement["shape"]): IconName {
  return shape === "line" ? "line" : shape === "ellipse" ? "circle" : shape === "rect" || !shape ? "square" : "star";
}

function ToolButton({
  icon,
  label,
  title,
  onClick,
  active,
  accent,
  disabled,
}: {
  icon: IconName;
  label?: string;
  title?: string;
  onClick: () => void;
  active?: boolean;
  accent?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={["tool-btn", active && "is-active", accent && "tool-btn--accent", !label && "tool-btn--icon"].filter(Boolean).join(" ")}
      title={title ?? label}
      aria-label={title ?? label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
      {label && <span>{label}</span>}
    </button>
  );
}

/** Tombol dengan panel kecil yang muncul di bawahnya (warna, garis tepi, bentuk). */
function Popover({ button, children, className }: { button: (open: boolean, toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  return (
    <span className={className ? `popover ${className}` : "popover"} ref={ref}>
      {button(open, () => setOpen((o) => !o))}
      {open && <div className="popover__panel">{children(() => setOpen(false))}</div>}
    </span>
  );
}

const SHAPES: { shape: NonNullable<SlideElement["shape"]>; label: string; icon: IconName; rounded?: boolean }[] = [
  { shape: "rect", label: "Kotak", icon: "square" },
  { shape: "rect", label: "Kotak membulat", icon: "square", rounded: true },
  { shape: "ellipse", label: "Lingkaran", icon: "circle" },
  { shape: "line", label: "Garis", icon: "line" },
  { shape: "triangle", label: "Segitiga", icon: "star" },
  { shape: "diamond", label: "Belah ketupat", icon: "star" },
  { shape: "arrow", label: "Panah", icon: "star" },
  { shape: "star", label: "Bintang", icon: "star" },
];

/** Satu menu "Bentuk" berisi semua pilihan bentuk. */
function ShapeMenu({ onPick }: { onPick: (shape: NonNullable<SlideElement["shape"]>, rounded?: boolean) => void }) {
  return (
    <Popover
      button={(open, toggle) => (
        <button type="button" className={open ? "tool-btn is-active" : "tool-btn"} aria-expanded={open} title={t("Tambah bentuk")} onClick={toggle}>
          <Icon name="shapes" size={16} />
          <span>{t("Bentuk")}</span>
          <Icon name="chevronDown" size={12} />
        </button>
      )}
    >
      {(close) => (
        <div className="shape-menu" role="menu" aria-label={t("Bentuk")}>
          {SHAPES.map((s) => (
            <button
              key={s.label}
              type="button"
              role="menuitem"
              className="shape-menu__item"
              onClick={() => {
                close();
                onPick(s.shape, s.rounded);
              }}
            >
              <span className="shape-menu__preview">
                <ShapePreview shape={s.shape} rounded={s.rounded} />
              </span>
              <span>{t(s.label)}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}

/** "Gambar/Video": pilih dulu dari pustaka media atau dari file; baru setelah itu ditambahkan. */
function MediaMenu({ media, onPick, onAddFile }: { media: Media[]; onPick: (id: number) => void; onAddFile: () => void }) {
  return (
    <Popover
      className="media-menu"
      button={(open, toggle) => (
        <button type="button" className={open ? "tool-btn is-active" : "tool-btn"} aria-expanded={open} title={t("Tambah gambar, GIF, atau video")} onClick={toggle}>
          <Icon name="image" size={16} />
          <span>{t("Gambar/Video")}</span>
          <Icon name="chevronDown" size={12} />
        </button>
      )}
    >
      {(close) => (
        <div className="media-menu__body">
          <p className="media-menu__hint">{t("Pilih gambar, GIF, atau video untuk ditambahkan ke slide.")}</p>
          <BackgroundPicker
            media={media}
            value={null}
            onChange={(id) => {
              if (id == null) return;
              close();
              onPick(id);
            }}
            onAdd={() => {
              close();
              onAddFile();
            }}
          />
        </div>
      )}
    </Popover>
  );
}

function ShapePreview({ shape, rounded }: { shape: NonNullable<SlideElement["shape"]>; rounded?: boolean }) {
  if (shape === "line") return <span className="shape-preview shape-preview--line" />;
  return (
    <span
      className={`shape-preview shape-preview--${shape}`}
      style={{ borderRadius: shape === "ellipse" ? "50%" : rounded ? "6px" : shape === "rect" ? "1px" : undefined, clipPath: shapeClip(shape) }}
    />
  );
}

/** Tombol warna: kotak warna kecil + panel pilihan warna. */
function ColorPop({ icon, label, value, onChange, noneLabel }: { icon: IconName; label: string; value: string | null | undefined; onChange: (v: string | null) => void; noneLabel: string }) {
  return (
    <Popover
      button={(open, toggle) => (
        <button type="button" className={open ? "tool-btn tool-btn--icon is-active" : "tool-btn tool-btn--icon"} title={label} aria-label={label} aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
          <span className="color-pop__icon">
            <Icon name={icon} size={16} />
            <span className="color-pop__bar" style={{ background: value ?? "transparent" }} data-none={value ? undefined : ""} />
          </span>
        </button>
      )}
    >
      {() => <ColorField label={label} value={value} noneLabel={noneLabel} onChange={onChange} />}
    </Popover>
  );
}

/** Bilah format yang selalu terlihat di atas kanvas, sesuai benda yang dipilih. */
function FormatBar({ el, onChange, onReplaceMedia }: { el: SlideElement | null; onChange: (patch: Partial<SlideElement>) => void; onReplaceMedia: () => void }) {
  if (!el) {
    return (
      <div className="free-format free-format--empty">
        <Icon name="palette" size={16} />
        <span>{t("Pilih teks atau benda di slide untuk mengatur huruf, warna, dan garis tepi.")}</span>
      </div>
    );
  }
  const size = el.size ?? 8;
  const setSize = (v: number) => onChange({ size: round(Math.min(30, Math.max(2, v))) });
  return (
    <div className="free-format" role="toolbar" aria-label={t("Format")}>
      {el.kind === "text" && (
        <>
          <select
            className="free-format__font"
            value={el.font ?? ""}
            style={{ fontFamily: fontByName(el.font)?.family }}
            onChange={(e) => onChange({ font: e.target.value || null })}
            aria-label={t("Jenis huruf")}
            title={t("Jenis huruf")}
          >
            <option value="">{t("Huruf tema")}</option>
            {SLIDE_FONTS.map((f) => (
              <option key={f.name} value={f.name} style={{ fontFamily: f.family }}>
                {f.name}
              </option>
            ))}
          </select>
          <span className="free-format__size" title={t("Ukuran huruf")}>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setSize(size - 0.5)} aria-label={t("Perkecil huruf")}>
              <Icon name="minus" size={14} />
            </button>
            <input
              type="number"
              min={2}
              max={30}
              step={0.5}
              value={round(size)}
              onChange={(e) => Number.isFinite(Number(e.target.value)) && setSize(Number(e.target.value))}
              aria-label={t("Ukuran huruf")}
            />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setSize(size + 0.5)} aria-label={t("Perbesar huruf")}>
              <Icon name="plus" size={14} />
            </button>
          </span>
          <span className="free-format__sep" />
          <ToolButton icon="bold" title={t("Tebal (seluruh kotak)")} active={!!el.bold} onClick={() => onChange({ bold: !el.bold })} />
          <ToolButton icon="italic" title={t("Miring (seluruh kotak)")} active={!!el.italic} onClick={() => onChange({ italic: !el.italic })} />
          <ToolButton icon="underline" title={t("Garis bawah (seluruh kotak)")} active={!!el.underline} onClick={() => onChange({ underline: !el.underline })} />
          <ColorPop icon="text" label={t("Warna teks")} value={el.color} noneLabel={t("Ikut tema")} onChange={(color) => onChange({ color })} />
          <Popover
            button={(open, toggle) => (
              <button
                type="button"
                className={open || el.outline ? "tool-btn tool-btn--icon is-active" : "tool-btn tool-btn--icon"}
                title={t("Garis tepi huruf")}
                aria-label={t("Garis tepi huruf")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={toggle}
              >
                <span className="color-pop__icon">
                  <Icon name="outline" size={16} />
                  <span className="color-pop__bar" style={{ background: el.outline ?? "transparent" }} data-none={el.outline ? undefined : ""} />
                </span>
              </button>
            )}
          >
            {() => <OutlineFields el={el} onChange={onChange} />}
          </Popover>
          <ToolButton icon="shadow" title={t("Bayangan teks")} active={!!el.shadow} onClick={() => onChange({ shadow: !el.shadow })} />
          <span className="free-format__sep" />
          {(["left", "center", "right"] as const).map((a) => (
            <ToolButton
              key={a}
              icon={a === "left" ? "alignLeft" : a === "center" ? "alignCenter" : "alignRight"}
              title={t(a === "left" ? "Rata kiri" : a === "center" ? "Rata tengah" : "Rata kanan")}
              active={(el.align ?? "center") === a}
              onClick={() => onChange({ align: a })}
            />
          ))}
          <span className="free-format__sep" />
          {(["top", "middle", "bottom"] as const).map((a) => (
            <ToolButton
              key={a}
              icon={a === "top" ? "alignTop" : a === "middle" ? "alignMiddle" : "alignBottom"}
              title={t(a === "top" ? "Rata atas" : a === "middle" ? "Tengah tegak" : "Rata bawah")}
              active={(el.valign ?? "middle") === a}
              onClick={() => onChange({ valign: a })}
            />
          ))}
          <span className="free-format__sep" />
          <ColorPop icon="fill" label={t("Latar kotak")} value={el.fill} noneLabel={t("Tanpa")} onChange={(fill) => onChange({ fill })} />
        </>
      )}
      {el.kind === "shape" && (
        <>
          {el.shape !== "line" && <ColorPop icon="fill" label={t("Warna isi")} value={el.fill} noneLabel={t("Tanpa")} onChange={(fill) => onChange({ fill })} />}
          <ColorPop
            icon="line"
            label={el.shape === "line" ? t("Warna garis") : t("Warna tepi")}
            value={el.stroke}
            noneLabel={t("Tanpa")}
            onChange={(stroke) => onChange({ stroke, strokeWidth: stroke && !(el.strokeWidth ?? 0) ? 0.4 : el.strokeWidth })}
          />
          <label className="free-format__range" title={el.shape === "line" ? t("Tebal garis") : t("Tebal tepi")}>
            <span>{el.shape === "line" ? t("Tebal garis") : t("Tebal tepi")}</span>
            <input type="range" min={0} max={5} step={0.1} value={el.strokeWidth ?? 0} onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })} />
          </label>
        </>
      )}
      {el.kind === "media" && (
        <>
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
          <ToolButton icon="image" label={t("Ganti gambar/video…")} onClick={onReplaceMedia} />
        </>
      )}
      <span className="spacer" />
      <label className="free-format__range" title={t("Keburaman")}>
        <Icon name="opacity" size={14} />
        <input type="range" min={5} max={100} step={1} value={Math.round((el.opacity ?? 1) * 100)} onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })} aria-label={t("Keburaman")} />
        <output>{Math.round((el.opacity ?? 1) * 100)}%</output>
      </label>
    </div>
  );
}

function OutlineFields({ el, onChange }: { el: SlideElement; onChange: (patch: Partial<SlideElement>) => void }) {
  return (
    <div className="free-outline">
      <ColorField
        label={t("Garis tepi huruf")}
        value={el.outline}
        noneLabel={t("Tanpa")}
        onChange={(outline) => onChange({ outline, outlineWidth: outline ? el.outlineWidth || 0.15 : null })}
      />
      <label className="free-range">
        <span>
          {t("Tebal garis tepi")} <output>{(el.outlineWidth ?? 0).toFixed(2)}</output>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={el.outlineWidth ?? 0}
          onChange={(e) => {
            const w = Number(e.target.value);
            onChange({ outlineWidth: w || null, outline: w ? el.outline ?? "#000000" : el.outline });
          }}
        />
      </label>
    </div>
  );
}

function ElementPanel({
  el,
  title,
  media,
  onChange,
  onRemove,
  onDuplicate,
  onFront,
  onBack,
  onAddMedia,
}: {
  el: SlideElement;
  title: string;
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
      <section className="free-section">
        <h4 className="free-section__title">
          <span>{title}</span>
          <span className="free-section__tools">
            <ToolButton icon="front" title={t("Bawa ke depan")} onClick={onFront} />
            <ToolButton icon="back" title={t("Kirim ke belakang")} onClick={onBack} />
            <ToolButton icon="copy" title={t("Gandakan (Ctrl+D)")} onClick={onDuplicate} />
            <ToolButton icon="trash" title={t("Hapus (Delete)")} onClick={onRemove} />
          </span>
        </h4>
        {isMedia && (
          <div className="field">
            <span>{t("Gambar, GIF, atau video")}</span>
            <BackgroundPicker media={media} value={el.mediaId ?? null} onChange={(id) => id != null && onChange({ mediaId: id })} onAdd={onAddMedia} />
          </div>
        )}
        {el.kind === "shape" && (
          <div className="shape-menu shape-menu--inline" role="radiogroup" aria-label={t("Bentuk")}>
            {SHAPES.filter((s) => !s.rounded).map((s) => (
              <button
                key={s.label}
                type="button"
                role="radio"
                aria-checked={el.shape === s.shape}
                className={el.shape === s.shape ? "shape-menu__item is-active" : "shape-menu__item"}
                title={t(s.label)}
                onClick={() => onChange({ shape: s.shape })}
              >
                <span className="shape-menu__preview">
                  <ShapePreview shape={s.shape} />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {isText && (
        <section className="free-section">
          <h4>{t("Huruf")}</h4>
          <label className="field">
            {t("Jenis huruf")}
            <select value={el.font ?? ""} style={{ fontFamily: fontByName(el.font)?.family }} onChange={(e) => onChange({ font: e.target.value || null })}>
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
          <ColorField label={t("Warna teks")} value={el.color} noneLabel={t("Ikut tema")} onChange={(color) => onChange({ color })} />
          <OutlineFields el={el} onChange={onChange} />
          <label className="free-check">
            <input type="checkbox" checked={!!el.shadow} onChange={(e) => onChange({ shadow: e.target.checked })} />
            {t("Bayangan teks")}
          </label>
        </section>
      )}

      {!isMedia && (
        <section className="free-section">
          <h4>{isText ? t("Kotak teks") : isLine ? t("Garis") : t("Isi & tepi")}</h4>
          {!isLine && <ColorField label={isText ? t("Latar kotak") : t("Warna isi")} value={el.fill} noneLabel={t("Tanpa")} onChange={(fill) => onChange({ fill })} />}
          <ColorField label={isLine ? t("Warna garis") : t("Warna tepi")} value={el.stroke} noneLabel={t("Tanpa")} onChange={(stroke) => onChange({ stroke })} />
          <label className="free-range">
            <span>
              {isLine ? t("Tebal garis") : t("Tebal tepi")} <output>{(el.strokeWidth ?? 0).toFixed(1)}</output>
            </span>
            <input type="range" min={0} max={5} step={0.1} value={el.strokeWidth ?? 0} onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })} />
          </label>
          {!isLine && (el.shape === "rect" || isText) && (
            <label className="free-range">
              <span>
                {t("Sudut membulat")} <output>{(el.radius ?? 0).toFixed(1)}</output>
              </span>
              <input type="range" min={0} max={30} step={0.5} value={el.radius ?? 0} onChange={(e) => onChange({ radius: Number(e.target.value) || null })} />
            </label>
          )}
        </section>
      )}
      {isMedia && (
        <section className="free-section">
          <h4>{t("Tampilan")}</h4>
          <label className="free-range">
            <span>
              {t("Sudut membulat")} <output>{(el.radius ?? 0).toFixed(1)}</output>
            </span>
            <input type="range" min={0} max={30} step={0.5} value={el.radius ?? 0} onChange={(e) => onChange({ radius: Number(e.target.value) || null })} />
          </label>
        </section>
      )}

      <section className="free-section">
        <h4>{t("Posisi & ukuran")}</h4>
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
          {(isMedia || el.kind === "shape") && (
            <button type="button" onClick={() => onChange({ x: 0, y: 0, w: 100, h: 100 })}>
              {t("Penuhi slide")}
            </button>
          )}
        </div>
        <label className="free-range">
          <span>
            {t("Putar")} <output>{Math.round(el.rotate ?? 0)}°</output>
          </span>
          <input type="range" min={-180} max={180} step={1} value={el.rotate ?? 0} onChange={(e) => onChange({ rotate: Number(e.target.value) })} />
        </label>
        <label className="free-range">
          <span>
            {t("Keburaman")} <output>{Math.round((el.opacity ?? 1) * 100)}%</output>
          </span>
          <input type="range" min={5} max={100} step={1} value={Math.round((el.opacity ?? 1) * 100)} onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })} />
        </label>
      </section>
    </div>
  );
}
