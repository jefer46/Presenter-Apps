import { useEffect, useRef } from "react";
import { parseSequence, sectionGroup, sectionKeys, sectionLabel } from "../lib/lyrics";
import { beginDrag, isOver, registerDropTarget, useDragState } from "../lib/pointerDrag";
import { t } from "../lib/i18n";

interface Props {
  lyrics: string;
  sequence: string;
  onChange: (sequence: string) => void;
}

const norm = (key: string) => key.replace(/\s+/g, "").toUpperCase();

/** Posisi sisip di antara chip (baris demi baris, kiri ke kanan). */
function chipInsertion(row: HTMLElement, x: number, y: number): number {
  const chips = row.querySelectorAll<HTMLElement>("[data-chip-index]");
  for (let i = 0; i < chips.length; i++) {
    const r = chips[i].getBoundingClientRect();
    if (y < r.top) return i;
    if (y <= r.bottom && x < r.left + r.width / 2) return i;
  }
  return chips.length;
}

/**
 * Urutan tampil lagu sebagai kotak berwarna: klik atau seret bagian dari
 * daftar ke baris urutan, seret untuk menyusun ulang, × atau seret keluar
 * untuk membuang. Urutan kosong = ikut urutan lirik.
 */
export function ArrangementEditor({ lyrics, sequence, onChange }: Props) {
  const sections = sectionKeys(lyrics);
  const tokens = parseSequence(sequence);
  const known = new Set(sections.map((s) => norm(s.key)));
  const rowRef = useRef<HTMLDivElement>(null);
  const paletteRef = useRef<HTMLDivElement>(null);
  const state = useRef({ tokens, onChange });
  state.current = { tokens, onChange };
  const drag = useDragState();

  useEffect(() => {
    const row = rowRef.current;
    const palette = paletteRef.current;
    if (!row || !palette) return;
    const offRow = registerDropTarget(row, {
      accepts: (p) => p.kind === "section",
      onDrop: (p, x, y) => {
        if (p.kind !== "section") return;
        const next = [...state.current.tokens];
        let at = chipInsertion(row, x, y);
        if (p.from !== null) {
          next.splice(p.from, 1);
          if (at > p.from) at--;
        }
        next.splice(at, 0, p.key);
        state.current.onChange(next.join(" "));
      },
    });
    // Chip dari urutan yang diseret kembali ke daftar bagian = dibuang.
    const offPalette = registerDropTarget(palette, {
      accepts: (p) => p.kind === "section" && p.from !== null,
      onDrop: (p) => {
        if (p.kind !== "section" || p.from === null) return;
        const next = [...state.current.tokens];
        next.splice(p.from, 1);
        state.current.onChange(next.join(" "));
      },
    });
    return () => {
      offRow();
      offPalette();
    };
  }, []);

  if (sections.length === 0) {
    return <small className="hint">{t("Tulis penanda bagian seperti [V1], [C], [B] di lirik untuk menyusun urutan tampil.")}</small>;
  }

  const sectionDrag = drag?.payload.kind === "section" ? drag.payload : null;
  const overRow = sectionDrag && isOver(rowRef.current, drag) ? chipInsertion(rowRef.current!, drag!.x, drag!.y) : null;
  const removing = sectionDrag && sectionDrag.from !== null && isOver(paletteRef.current, drag);
  const remove = (i: number) => onChange(tokens.filter((_, j) => j !== i).join(" "));
  // Urutan kosong: tampilkan urutan lirik (redup) sebagai titik awal.
  const shown = tokens.length ? tokens : sections.map((s) => s.key);

  return (
    <div className="arrangement">
      <div className={removing ? "arrangement__palette is-removing" : "arrangement__palette"} ref={paletteRef}>
        <span className="arrangement__hint">{removing ? t("Lepaskan untuk membuang") : t("Bagian:")}</span>
        {sections.map((s) => (
          <button
            key={s.key}
            type="button"
            className={`arr-chip arr-chip--${sectionGroup(s.key) ?? "other"}`}
            onClick={() => onChange([...tokens, s.key].join(" "))}
            onPointerDown={(e) => beginDrag(e, { kind: "section", key: s.key, from: null, title: s.label })}
            title={t("Klik untuk menambah di akhir, atau seret ke posisi")}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div
        className={[
          "arrangement__row",
          !tokens.length && "is-default",
          sectionDrag && "is-drop-ready",
          overRow !== null && "is-drop-target",
        ]
          .filter(Boolean)
          .join(" ")}
        ref={rowRef}
      >
        {shown.map((key, i) => (
          <div
            key={`${key}-${i}`}
            data-chip-index={tokens.length ? i : undefined}
            className={[
              "arr-chip",
              `arr-chip--${sectionGroup(key) ?? "other"}`,
              tokens.length && !known.has(norm(key)) && "is-unknown",
              overRow === i && "is-drop-before",
              sectionDrag?.from === i && "is-drag-source",
            ]
              .filter(Boolean)
              .join(" ")}
            onPointerDown={(e) => {
              if (!tokens.length || (e.target as HTMLElement).closest(".arr-chip__x")) return;
              beginDrag(e, { kind: "section", key, from: i, title: sectionLabel(key) });
            }}
          >
            {sectionLabel(key)}
            {tokens.length > 0 && (
              <button type="button" className="arr-chip__x" onClick={() => remove(i)} aria-label={t("Buang")}>
                ×
              </button>
            )}
          </div>
        ))}
        {overRow !== null && overRow >= tokens.length && <span className="arrangement__end" />}
      </div>
      <div className="arrangement__footer">
        <small className="hint">
          {tokens.length
            ? t("Seret untuk menyusun ulang; seret ke daftar bagian atau klik × untuk membuang.")
            : t("Mengikuti urutan lirik. Klik atau seret bagian untuk membuat urutan sendiri.")}
        </small>
        {tokens.length > 0 && (
          <button type="button" className="linklike" onClick={() => onChange("")}>
            {t("Ikuti urutan lirik")}
          </button>
        )}
      </div>
    </div>
  );
}
