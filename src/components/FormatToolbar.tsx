import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { formatSelection, type FormatCommand } from "../lib/formatEdit";
import { t } from "../lib/i18n";

interface Props {
  /** Kolom teks yang diformat. */
  target: RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
}

const COLORS = ["#ffffff", "#facc15", "#f59e0b", "#f97316", "#ef4444", "#ec4899", "#22c55e", "#38bdf8", "#3b82f6", "#a855f7", "#111827"];

/**
 * Menulis hasil format ke kolom teks. Lewat execCommand agar Ctrl+Z bawaan
 * kolom teks tetap bisa membatalkannya; bila tidak didukung, nilai diganti langsung.
 */
function write(el: HTMLTextAreaElement, next: string, start: number, end: number, onChange: (value: string) => void): void {
  const old = el.value;
  let from = 0;
  while (from < old.length && from < next.length && old[from] === next[from]) from++;
  let tail = 0;
  while (tail < old.length - from && tail < next.length - from && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  el.focus();
  el.setSelectionRange(from, old.length - tail);
  let done = false;
  try {
    done = document.execCommand("insertText", false, next.slice(from, next.length - tail));
  } catch {
    done = false;
  }
  if (!done || el.value !== next) onChange(next);
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(start, end);
  });
}

/** Menjalankan satu perintah format pada pilihan di kolom teks. */
export function runFormat(el: HTMLTextAreaElement | null, command: FormatCommand, onChange: (value: string) => void): void {
  if (!el) return;
  const { selectionStart, selectionEnd, value } = el;
  const edit = formatSelection(value, selectionStart, selectionEnd, command);
  if (edit) {
    write(el, edit.text, edit.start, edit.end, onChange);
    return;
  }
  // Kursor di tempat kosong: sisipkan pasangan penanda, kursor di tengahnya.
  if (command.kind === "toggle" && selectionStart === selectionEnd) {
    const marker = { bold: "**", italic: "*", underline: "__", strike: "~~", highlight: "==" }[command.key];
    const next = value.slice(0, selectionStart) + marker + marker + value.slice(selectionEnd);
    write(el, next, selectionStart + marker.length, selectionStart + marker.length, onChange);
  }
}

/** Ctrl+B / Ctrl+I / Ctrl+U di kolom teks. Hasil true = sudah ditangani. */
export function handleFormatKey(e: KeyboardEvent<HTMLTextAreaElement>, onChange: (value: string) => void): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
  const key = e.key.toLowerCase();
  const command: FormatCommand | null =
    key === "b" ? { kind: "toggle", key: "bold" } : key === "i" ? { kind: "toggle", key: "italic" } : key === "u" ? { kind: "toggle", key: "underline" } : null;
  if (!command || e.shiftKey) return false;
  e.preventDefault();
  e.stopPropagation();
  runFormat(e.currentTarget, command, onChange);
  return true;
}

/** Baris tombol format di atas kolom teks slide, lirik lagu, dan liturgi. */
export function FormatToolbar({ target, onChange }: Props) {
  const [palette, setPalette] = useState(false);
  const [lastColor, setLastColor] = useState("#facc15");
  const paletteRef = useRef<HTMLDivElement>(null);
  const run = (command: FormatCommand) => runFormat(target.current, command, onChange);

  useEffect(() => {
    if (!palette) return;
    const close = (e: MouseEvent) => {
      if (!paletteRef.current?.contains(e.target as Node)) setPalette(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [palette]);

  const color = (value: string | null) => {
    if (value) setLastColor(value);
    setPalette(false);
    run({ kind: "color", color: value });
  };

  // onMouseDown + preventDefault: kolom teks tidak kehilangan pilihannya.
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();
  const button = (label: string, title: string, command: FormatCommand, className?: string) => (
    <button type="button" className={className} title={title} aria-label={title} onMouseDown={keep} onClick={() => run(command)}>
      {label}
    </button>
  );

  return (
    <div className="format-toolbar" role="toolbar" aria-label={t("Format teks")}>
      {button("B", t("Tebal (Ctrl+B)"), { kind: "toggle", key: "bold" }, "format-toolbar__b")}
      {button("I", t("Miring (Ctrl+I)"), { kind: "toggle", key: "italic" }, "format-toolbar__i")}
      {button("U", t("Garis bawah (Ctrl+U)"), { kind: "toggle", key: "underline" }, "format-toolbar__u")}
      {button("S", t("Coret"), { kind: "toggle", key: "strike" }, "format-toolbar__s")}
      {button("ab", t("Stabilo (sorot)"), { kind: "toggle", key: "highlight" }, "format-toolbar__mark")}
      <span className="format-toolbar__color" ref={paletteRef}>
        <button type="button" title={t("Warna huruf")} aria-label={t("Warna huruf")} onMouseDown={keep} onClick={() => color(lastColor)}>
          <span className="format-toolbar__a" style={{ borderBottomColor: lastColor }}>
            A
          </span>
        </button>
        <button
          type="button"
          className="format-toolbar__more"
          title={t("Pilih warna huruf")}
          aria-label={t("Pilih warna huruf")}
          aria-expanded={palette}
          onMouseDown={keep}
          onClick={() => setPalette((p) => !p)}
        >
          ▾
        </button>
        {palette && (
          <div className="format-toolbar__palette">
            {COLORS.map((c) => (
              <button key={c} type="button" className="format-toolbar__swatch" style={{ background: c }} title={c} aria-label={c} onMouseDown={keep} onClick={() => color(c)} />
            ))}
            <span className="format-toolbar__custom" title={t("Warna lain…")}>
              <input type="color" value={lastColor} onChange={(e) => setLastColor(e.target.value)} />
              <button type="button" onClick={() => color(lastColor)}>
                {t("Pakai")}
              </button>
            </span>
            <button type="button" className="format-toolbar__nocolor" onClick={() => color(null)}>
              {t("Tanpa warna")}
            </button>
          </div>
        )}
      </span>
      {button("Aa", t("HURUF BESAR / kecil"), { kind: "case" })}
      {button("⨯", t("Hapus format"), { kind: "clear" }, "format-toolbar__clear")}
      <span className="format-toolbar__hint">{t("Pilih teks, lalu klik tombol format.")}</span>
    </div>
  );
}
