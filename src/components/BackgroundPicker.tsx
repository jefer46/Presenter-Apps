import { mediaUrl } from "../lib/media";
import type { Media } from "../lib/types";
import { t } from "../lib/i18n";

interface Props {
  media: Media[];
  value: number | null;
  onChange: (id: number | null) => void;
  /** Label pilihan tanpa media, mis. "Latar tema" atau "Ikuti ibadah". */
  noneLabel?: string;
  /** Tombol "+ Tambah" untuk menyalin file baru ke pustaka media. */
  onAdd?: () => void;
}

/** Deretan gambar kecil untuk memilih latar foto/video. */
export function BackgroundPicker({ media, value, onChange, noneLabel, onAdd }: Props) {
  const usable = media.filter((m) => !m.missing);
  return (
    <div className="bg-picker" role="listbox" aria-label={t("Pilih latar")}>
      {onAdd && (
        <button type="button" className="bg-picker__add" onClick={onAdd} title={t("Tambah foto, GIF, atau video loop dari komputer")}>
          <span className="bg-picker__thumb">＋</span>
          <span className="bg-picker__name">{t("Tambah file…")}</span>
        </button>
      )}
      {noneLabel != null && (
      <button
        type="button"
        role="option"
        aria-selected={value === null}
        className={value === null ? "is-selected" : ""}
        onClick={() => onChange(null)}
      >
        <span className="bg-picker__thumb">Aa</span>
        <span className="bg-picker__name">{noneLabel}</span>
      </button>
      )}
      {usable.map((m) => (
        <button
          key={m.id}
          type="button"
          role="option"
          aria-selected={value === m.id}
          className={value === m.id ? "is-selected" : ""}
          onClick={() => onChange(m.id)}
          title={m.name}
        >
          <span className="bg-picker__thumb">
            {m.thumbPath ? <img src={mediaUrl(m.thumbPath)} alt="" /> : m.kind === "video" ? "▶" : "🖼"}
          </span>
          <span className="bg-picker__name">
            {m.kind === "video" ? "▶ " : ""}
            {m.name}
          </span>
        </button>
      ))}
      {usable.length === 0 && !onAdd && <span className="muted hint">{t("Impor foto/video di tab Media untuk memakai latar sendiri.")}</span>}
    </div>
  );
}
