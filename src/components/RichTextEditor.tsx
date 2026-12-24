import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { FormatCommand } from "../lib/formatEdit";
import { activeStyle, docFromMarkup, formatDoc, locate, markupFromDoc, offsetOf, plainOf, replaceRange, softBreak, styleAt, tidySpacers, type RichLine } from "../lib/richDoc";
import { domToOffset, offsetToDom, readDoc, renderDoc } from "../lib/richDom";
import { stripInline, type InlineStyle } from "../lib/richText";
import { FormatToolbar } from "./FormatToolbar";

interface Props {
  /** Teks berpenanda (lihat richText.ts). */
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  /** Tinggi minimum dalam baris. */
  rows?: number;
  autoFocus?: boolean;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  /** Posisi kursor (offset teks polos) berubah, mis. untuk menandai slide di pratinjau. */
  onCaret?: (offset: number, plain: string) => void;
  /** Tampilkan toolbar format (bawaan: ya). */
  toolbar?: boolean;
  /** Kelas tambahan, mis. "rte--inline" untuk mengetik langsung di slide. */
  className?: string;
  /** Gaya kolom ketik (huruf, ukuran, warna). */
  areaStyle?: CSSProperties;
  /** Pilih semua teks saat mulai (bersama autoFocus). */
  selectAll?: boolean;
  onBlur?: () => void;
  /** Teks samar saat kolom kosong (teks berpenanda, ditampilkan tanpa simbol). */
  placeholder?: string;
}

interface Snapshot {
  markup: string;
  start: number;
  end: number;
}

type EditKind = "type" | "delete" | "break" | "format" | "paste" | "sync";

/** Atribut penanda: menu Ctrl+Z aplikasi meneruskan urungkan ke editor ini. */
export const RICH_EDITOR_ATTR = "data-rich-editor";
export const RICH_HISTORY_EVENT = "rich-history";

/**
 * Kolom teks berformat: tebal, miring, garis bawah, dst. langsung terlihat
 * tanpa simbol penanda. Nilai yang keluar-masuk tetap teks berpenanda, jadi
 * penyimpanan, pratinjau, dan proyektor tidak berubah.
 */
export function RichTextEditor({
  value,
  onChange,
  ariaLabel,
  rows = 8,
  autoFocus,
  onKeyDown,
  onCaret,
  toolbar = true,
  className,
  areaStyle,
  selectAll,
  onBlur,
  placeholder,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<RichLine[]>([[]]);
  const emitted = useRef<string | null>(null);
  const selRef = useRef({ start: 0, end: 0 });
  const history = useRef<{ entries: Snapshot[]; index: number; at: number; kind: EditKind | null }>({ entries: [], index: -1, at: 0, kind: null });
  const lastHistoryRun = useRef(0);
  const pending = useRef<{ pos: number; style: InlineStyle } | null>(null);
  const composing = useRef(false);
  const [active, setActive] = useState<InlineStyle>({});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onCaretRef = useRef(onCaret);
  onCaretRef.current = onCaret;

  const readSelection = useCallback((): { start: number; end: number } => {
    const root = rootRef.current;
    const sel = root?.ownerDocument.getSelection();
    if (!root || !sel || !sel.anchorNode || !root.contains(sel.anchorNode) || !sel.focusNode || !root.contains(sel.focusNode)) return selRef.current;
    const a = domToOffset(root, sel.anchorNode, sel.anchorOffset);
    const b = domToOffset(root, sel.focusNode, sel.focusOffset);
    return { start: Math.min(a, b), end: Math.max(a, b) };
  }, []);

  const placeSelection = useCallback((start: number, end: number) => {
    const root = rootRef.current;
    if (!root) return;
    selRef.current = { start, end };
    if (root.ownerDocument.activeElement !== root) root.focus({ preventScroll: true });
    const sel = root.ownerDocument.getSelection();
    if (!sel) return;
    const a = offsetToDom(root, start);
    const b = offsetToDom(root, end);
    try {
      sel.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
    } catch {
      /* posisi di luar jangkauan: biarkan */
    }
  }, []);

  const refreshActive = useCallback((start: number, end: number) => {
    const p = pending.current;
    setActive(p && p.pos === start && start === end ? p.style : activeStyle(docRef.current, start, end));
    onCaretRef.current?.(start, plainOf(docRef.current));
  }, []);

  /** Menyimpan perubahan model: gambar ulang, pilihan, kirim nilai, dan riwayat. */
  const commit = useCallback(
    (doc: RichLine[], start: number, end: number, kind: EditKind) => {
      const root = rootRef.current;
      if (!root) return;
      ({ doc, start, end } = tidySpacers(doc, start, end));
      const markup = markupFromDoc(doc);
      docRef.current = docFromMarkup(markup);
      renderDoc(root, docRef.current);
      placeSelection(start, end);
      const h = history.current;
      const now = Date.now();
      if (markup !== emitted.current) {
        emitted.current = markup;
        onChangeRef.current(markup);
        // Ketikan beruntun digabung menjadi satu langkah urungkan.
        const merge = (kind === "type" || kind === "delete") && h.kind === kind && now - h.at < 1000 && h.index === h.entries.length - 1 && h.index > 0;
        if (merge) h.entries[h.index] = { markup, start, end };
        else {
          h.entries = h.entries.slice(0, h.index + 1);
          h.entries.push({ markup, start, end });
          if (h.entries.length > 300) h.entries.shift();
          h.index = h.entries.length - 1;
        }
      } else if (h.entries[h.index]) {
        h.entries[h.index] = { ...h.entries[h.index], start, end };
      }
      h.at = now;
      h.kind = kind;
      refreshActive(start, end);
    },
    [placeSelection, refreshActive],
  );

  const runHistory = useCallback(
    (kind: "undo" | "redo") => {
      // Menu dan tombol keyboard bisa datang bersamaan untuk satu tekanan.
      const now = Date.now();
      if (now - lastHistoryRun.current < 300) return;
      lastHistoryRun.current = now;
      const h = history.current;
      const target = kind === "undo" ? h.index - 1 : h.index + 1;
      const entry = h.entries[target];
      if (!entry) return;
      h.index = target;
      h.kind = null;
      const root = rootRef.current;
      if (!root) return;
      pending.current = null;
      emitted.current = entry.markup;
      docRef.current = docFromMarkup(entry.markup);
      renderDoc(root, docRef.current);
      placeSelection(entry.start, entry.end);
      onChangeRef.current(entry.markup);
      refreshActive(entry.start, entry.end);
    },
    [placeSelection, refreshActive],
  );

  const runFormat = useCallback(
    (command: FormatCommand) => {
      const { start, end } = readSelection();
      const doc = docRef.current;
      const next = formatDoc(doc, start, end, command);
      if (next) {
        pending.current = null;
        commit(next, start, end, "format");
        return;
      }
      // Kursor di tempat kosong: gaya berlaku untuk huruf yang akan diketik.
      if (start === end && (command.kind === "toggle" || command.kind === "color")) {
        const base = pending.current?.pos === start ? pending.current.style : styleAt(doc, start);
        const style: InlineStyle = { ...base };
        if (command.kind === "toggle") style[command.key] = !base[command.key] || undefined;
        else style.color = command.color ?? undefined;
        pending.current = { pos: start, style };
        placeSelection(start, end);
        setActive(style);
      }
    },
    [commit, placeSelection, readSelection],
  );

  const insert = useCallback(
    (text: string, kind: EditKind) => {
      const { start, end } = readSelection();
      const p = pending.current;
      const style = p && p.pos === start && start === end ? p.style : undefined;
      pending.current = null;
      const r = replaceRange(docRef.current, start, end, text, style);
      commit(r.doc, r.caret, r.caret, kind);
    },
    [commit, readSelection],
  );

  const remove = useCallback(
    (start: number, end: number) => {
      if (start === end) return;
      pending.current = null;
      const r = replaceRange(docRef.current, start, end, "");
      commit(r.doc, Math.min(start, end), Math.min(start, end), "delete");
    },
    [commit],
  );

  // Nilai dari luar (dialog dibuka, "kembalikan teks otomatis", urungkan aplikasi).
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || value === emitted.current) return;
    emitted.current = value;
    docRef.current = docFromMarkup(value);
    renderDoc(root, docRef.current);
    history.current = { entries: [{ markup: value, start: 0, end: 0 }], index: 0, at: 0, kind: null };
    pending.current = null;
  }, [value]);

  useEffect(() => {
    if (!autoFocus) return;
    const end = plainOf(docRef.current).length;
    placeSelection(selectAll ? 0 : end, end);
    refreshActive(selectAll ? 0 : end, end);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus, placeSelection, refreshActive]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const rangeOf = (e: InputEvent) => {
      const ranges = e.getTargetRanges?.() ?? [];
      const r = ranges[0];
      if (r && !r.collapsed) {
        const a = domToOffset(root, r.startContainer, r.startOffset);
        const b = domToOffset(root, r.endContainer, r.endOffset);
        return { start: Math.min(a, b), end: Math.max(a, b) };
      }
      return null;
    };

    /** Rentang hapus saat peramban tidak memberi target (kursor tanpa pilihan). */
    const fallbackDelete = (type: string, start: number, end: number): [number, number] => {
      if (start !== end) return [start, end];
      const plain = plainOf(docRef.current);
      const { line, col } = locate(docRef.current, start);
      const lineStart = offsetOf(docRef.current, line, 0);
      const lineEnd = lineStart + docRef.current[line].length;
      switch (type) {
        case "deleteContentBackward": {
          const step = start >= 2 && /[\udc00-\udfff]/.test(plain[start - 1]) ? 2 : 1;
          return [Math.max(0, start - step), start];
        }
        case "deleteContentForward": {
          const step = /[\ud800-\udbff]/.test(plain[start] ?? "") ? 2 : 1;
          return [start, Math.min(plain.length, start + step)];
        }
        case "deleteWordBackward": {
          if (col === 0) return [Math.max(0, start - 1), start];
          const m = /\S*\s*$/.exec(plain.slice(lineStart, start));
          return [start - (m?.[0].length || 1), start];
        }
        case "deleteWordForward": {
          if (start === lineEnd) return [start, Math.min(plain.length, start + 1)];
          const m = /^\s*\S*/.exec(plain.slice(start, lineEnd));
          return [start, start + (m?.[0].length || 1)];
        }
        case "deleteSoftLineBackward":
        case "deleteHardLineBackward":
          return [col === 0 ? Math.max(0, start - 1) : lineStart, start];
        case "deleteSoftLineForward":
        case "deleteHardLineForward":
          return [start, start === lineEnd ? Math.min(plain.length, start + 1) : lineEnd];
        default:
          return [start, end];
      }
    };

    const onBeforeInput = (ev: Event) => {
      const e = ev as InputEvent;
      const type = e.inputType;
      if (type === "insertCompositionText") return;
      switch (type) {
        case "insertText":
        case "insertReplacementText": {
          e.preventDefault();
          const text = e.data ?? e.dataTransfer?.getData("text/plain") ?? "";
          const target = type === "insertReplacementText" ? rangeOf(e) : null;
          if (target) selRef.current = target;
          if (target) placeSelection(target.start, target.end);
          if (text) insert(text, "type");
          return;
        }
        case "insertParagraph":
          e.preventDefault();
          insert("\n", "break");
          return;
        case "insertLineBreak": {
          // Shift+Enter: baris jarak di slide yang sama (Enter + baris kosong = slide baru).
          e.preventDefault();
          const sel = readSelection();
          pending.current = null;
          const r = softBreak(docRef.current, sel.start, sel.end);
          commit(r.doc, r.caret, r.caret, "break");
          return;
        }
        case "insertFromPaste":
        case "insertFromDrop":
        case "insertFromYank": {
          e.preventDefault();
          const text = e.dataTransfer?.getData("text/plain");
          if (text) insert(text, "paste");
          return;
        }
        case "historyUndo":
        case "historyRedo":
          e.preventDefault();
          runHistory(type === "historyUndo" ? "undo" : "redo");
          return;
        case "formatBold":
        case "formatItalic":
        case "formatUnderline":
        case "formatStrikeThrough": {
          e.preventDefault();
          const key = ({ formatBold: "bold", formatItalic: "italic", formatUnderline: "underline", formatStrikeThrough: "strike" } as const)[type];
          runFormat({ kind: "toggle", key });
          return;
        }
        default:
          break;
      }
      if (type.startsWith("delete")) {
        e.preventDefault();
        const sel = rangeOf(e) ?? readSelection();
        const [a, b] = fallbackDelete(type, sel.start, sel.end);
        remove(a, b);
        return;
      }
      // Jenis lain (mis. format bawaan peramban): jangan biarkan mengubah DOM.
      if (type.startsWith("format")) e.preventDefault();
    };

    // Perubahan yang tidak tertangkap di atas (IME, ejaan otomatis): baca ulang DOM.
    const sync = () => {
      if (composing.current) return;
      const doc = readDoc(root);
      const { start, end } = readSelection();
      commit(doc, start, end, "sync");
    };
    const onCompositionStart = () => {
      composing.current = true;
    };
    const onCompositionEnd = () => {
      composing.current = false;
      sync();
    };
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      const text = e.clipboardData?.getData("text/plain");
      if (text) insert(text, "paste");
    };
    const onCut = (e: ClipboardEvent) => {
      const { start, end } = readSelection();
      if (start === end) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", plainOf(docRef.current).slice(start, end));
      remove(start, end);
    };
    const onCopy = (e: ClipboardEvent) => {
      const { start, end } = readSelection();
      if (start === end) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", plainOf(docRef.current).slice(start, end));
    };
    const onDrop = (e: DragEvent) => {
      // Teks yang dijatuhkan masuk di posisi kursor; berkas ditangani aplikasi.
      const text = e.dataTransfer?.getData("text/plain");
      if (!text) return;
      e.preventDefault();
      insert(text, "paste");
    };
    const onSelection = () => {
      const sel = root.ownerDocument.getSelection();
      if (!sel?.anchorNode || !root.contains(sel.anchorNode)) return;
      const s = readSelection();
      selRef.current = s;
      if (pending.current && pending.current.pos !== s.start) pending.current = null;
      refreshActive(s.start, s.end);
    };
    const onMenuHistory = (e: Event) => runHistory((e as CustomEvent<"undo" | "redo">).detail);

    root.addEventListener("beforeinput", onBeforeInput);
    root.addEventListener("input", sync);
    root.addEventListener("compositionstart", onCompositionStart);
    root.addEventListener("compositionend", onCompositionEnd);
    root.addEventListener("paste", onPaste);
    root.addEventListener("cut", onCut);
    root.addEventListener("copy", onCopy);
    root.addEventListener("drop", onDrop);
    root.addEventListener(RICH_HISTORY_EVENT, onMenuHistory);
    root.ownerDocument.addEventListener("selectionchange", onSelection);
    return () => {
      root.removeEventListener("beforeinput", onBeforeInput);
      root.removeEventListener("input", sync);
      root.removeEventListener("compositionstart", onCompositionStart);
      root.removeEventListener("compositionend", onCompositionEnd);
      root.removeEventListener("paste", onPaste);
      root.removeEventListener("cut", onCut);
      root.removeEventListener("copy", onCopy);
      root.removeEventListener("drop", onDrop);
      root.removeEventListener(RICH_HISTORY_EVENT, onMenuHistory);
      root.ownerDocument.removeEventListener("selectionchange", onSelection);
    };
  }, [commit, insert, placeSelection, readSelection, refreshActive, remove, runFormat, runHistory]);

  const keyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    const key = e.key.toLowerCase();
    if (mod && (key === "z" || key === "y")) {
      e.preventDefault();
      runHistory(key === "y" || e.shiftKey ? "redo" : "undo");
    } else if (mod && !e.shiftKey && (key === "b" || key === "i" || key === "u")) {
      e.preventDefault();
      e.stopPropagation();
      runFormat({ kind: "toggle", key: key === "b" ? "bold" : key === "i" ? "italic" : "underline" });
      return;
    }
    onKeyDown?.(e);
  };

  return (
    <div className={className ? `rte ${className}` : "rte"}>
      {toolbar && <FormatToolbar active={active} onCommand={runFormat} />}
      <div className="rte__box">
        <div
          ref={rootRef}
          className="rte__area"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          spellCheck={false}
          {...{ [RICH_EDITOR_ATTR]: "" }}
          style={{ minHeight: `${rows * 1.5 + 1}em`, ...areaStyle }}
          onKeyDown={keyDown}
          onBlur={onBlur}
        />
        {placeholder && !value.trim() && (
          <div className="rte__placeholder" aria-hidden="true">
            {placeholder.split("\n").map((line, i) => (
              <div key={i}>{stripInline(line) || "\u00a0"}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
