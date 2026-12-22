import { useEffect, useRef, useState } from "react";
import type { FormatCommand } from "../lib/formatEdit";
import type { InlineStyle } from "../lib/richText";
import { t } from "../lib/i18n";

interface Props {
  /** Gaya di kursor/pilihan, untuk menandai tombol yang aktif. */
  active: InlineStyle;
  onCommand: (command: FormatCommand) => void;
}

const COLORS = ["#ffffff", "#facc15", "#f59e0b", "#f97316", "#ef4444", "#ec4899", "#22c55e", "#38bdf8", "#3b82f6", "#a855f7", "#111827"];

/** Baris tombol format di atas editor teks slide, lirik lagu, dan liturgi. */
export function FormatToolbar({ active, onCommand }: Props) {
  const [palette, setPalette] = useState(false);
  const [lastColor, setLastColor] = useState("#facc15");
  const paletteRef = useRef<HTMLSpanElement>(null);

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
    onCommand({ kind: "color", color: value });
  };

  // onMouseDown + preventDefault: editor tidak kehilangan fokus dan pilihannya.
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();
  const button = (label: string, title: string, command: FormatCommand, className?: string, pressed?: boolean) => (
    <button
      type="button"
      className={[className, pressed ? "is-on" : ""].filter(Boolean).join(" ") || undefined}
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      onMouseDown={keep}
      onClick={() => onCommand(command)}
    >
      {label}
    </button>
  );

  return (
    <div className="format-toolbar" role="toolbar" aria-label={t("Format teks")}>
      {button("B", t("Tebal (Ctrl+B)"), { kind: "toggle", key: "bold" }, "format-toolbar__b", !!active.bold)}
      {button("I", t("Miring (Ctrl+I)"), { kind: "toggle", key: "italic" }, "format-toolbar__i", !!active.italic)}
      {button("U", t("Garis bawah (Ctrl+U)"), { kind: "toggle", key: "underline" }, "format-toolbar__u", !!active.underline)}
      {button("S", t("Coret"), { kind: "toggle", key: "strike" }, "format-toolbar__s", !!active.strike)}
      {button("ab", t("Stabilo (sorot)"), { kind: "toggle", key: "highlight" }, "format-toolbar__mark", !!active.highlight)}
      <span className="format-toolbar__color" ref={paletteRef}>
        <button type="button" title={t("Warna huruf")} aria-label={t("Warna huruf")} onMouseDown={keep} onClick={() => color(lastColor)}>
          <span className="format-toolbar__a" style={{ borderBottomColor: active.color ?? lastColor }}>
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
              <button
                key={c}
                type="button"
                className={active.color === c ? "format-toolbar__swatch is-on" : "format-toolbar__swatch"}
                style={{ background: c }}
                title={c}
                aria-label={c}
                onMouseDown={keep}
                onClick={() => color(c)}
              />
            ))}
            <span className="format-toolbar__custom" title={t("Warna lain…")}>
              <input type="color" value={lastColor} onChange={(e) => setLastColor(e.target.value)} />
              <button type="button" onClick={() => color(lastColor)}>
                {t("Pakai")}
              </button>
            </span>
            <button type="button" className="format-toolbar__nocolor" onMouseDown={keep} onClick={() => color(null)}>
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
