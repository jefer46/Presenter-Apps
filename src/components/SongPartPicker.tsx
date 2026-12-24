import { useRef } from "react";
import { t } from "../lib/i18n";
import { nextSelection, sectionGroup, type SongPart } from "../lib/lyrics";

interface Props {
  parts: SongPart[];
  /** Bagian terpilih; kosong = semua bagian. */
  selected: ReadonlySet<number>;
  onChange: (selected: Set<number>) => void;
  /** Klik dua kali pada bagian: langsung tambahkan. */
  onConfirm?: () => void;
}

/** Daftar bait lagu: Ctrl+klik memilih beberapa, Shift+klik rentang. */
export function SongPartPicker({ parts, selected, onChange, onConfirm }: Props) {
  const anchor = useRef<number | null>(null);
  if (parts.length === 0) return null;
  return (
    <div className="part-picker">
      <div className="part-picker__head">
        <button
          type="button"
          className={selected.size === 0 ? "part-picker__all is-on" : "part-picker__all"}
          aria-pressed={selected.size === 0}
          onClick={() => onChange(new Set())}
          title={t("Tambahkan semua bait lagu ini")}
        >
          <span className="part-picker__all-check" aria-hidden="true">
            {selected.size === 0 ? "✓" : ""}
          </span>
          {t("Semua bait")}
          <span className="part-picker__all-count">{parts.length}</span>
        </button>
        <span className={selected.size === 0 ? "part-picker__status" : "part-picker__status is-some"}>
          {selected.size === 0
            ? t("Semua bait ({n}) akan ditambahkan.", { n: parts.length })
            : t("{n} dari {total} bait dipilih.", { n: selected.size, total: parts.length })}
        </span>
      </div>
      <p className="part-picker__hint muted">{t("Klik bait untuk memilih; tahan Ctrl untuk memilih beberapa, Shift untuk rentang.")}</p>
      <ol className="part-picker__list" role="listbox" aria-multiselectable="true" aria-label={t("Bait lagu")}>
        {parts.map((part, i) => {
          const on = selected.has(i);
          return (
            <li key={i}>
              <button
                type="button"
                role="option"
                aria-selected={on}
                className={`part-picker__part${on ? " is-picked" : ""}${selected.size > 0 && !on ? " is-dimmed" : ""}`}
                data-group={sectionGroup(part.key) ?? undefined}
                onClick={(e) => {
                  onChange(nextSelection(selected, i, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }, anchor.current));
                  if (!e.shiftKey) anchor.current = i;
                }}
                onDoubleClick={onConfirm}
              >
                <span className="part-picker__label">
                  <span className="part-picker__check" aria-hidden="true">
                    {on ? "✓" : ""}
                  </span>
                  {part.label}
                </span>
                <pre>{part.text}</pre>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
