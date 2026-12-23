import { useState } from "react";
import { mediaUrl } from "../lib/media";
import { deleteUploadedMedia } from "../lib/mediaEvents";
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
  /** Sembunyikan tombol hapus (mis. di tempat yang hanya menampilkan pilihan). */
  noDelete?: boolean;
  onError?: (e: unknown) => void;
}

/** Deretan gambar kecil untuk memilih latar foto/video. */
export function BackgroundPicker({ media, value, onChange, noneLabel, onAdd, noDelete, onError }: Props) {
  const usable = media.filter((m) => !m.missing);
  // Hapus dua langkah: klik × lalu "Hapus" supaya tidak terhapus tanpa sengaja.
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const remove = async (m: Media) => {
    setBusy(true);
    try {
      await deleteUploadedMedia(m.id);
      if (value === m.id) onChange(null);
    } catch (e) {
      if (onError) onError(e);
      else console.error(e);
    } finally {
      setBusy(false);
      setConfirmId(null);
    }
  };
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
        <div key={m.id} className={confirmId === m.id ? "bg-picker__item is-confirming" : "bg-picker__item"}>
          <button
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
          {!noDelete && confirmId !== m.id && (
            <button
              type="button"
              className="bg-picker__delete"
              title={t("Hapus file “{name}” dari aplikasi", { name: m.name })}
              aria-label={t("Hapus file “{name}” dari aplikasi", { name: m.name })}
              onClick={() => setConfirmId(m.id)}
            >
              ×
            </button>
          )}
          {confirmId === m.id && (
            <div className="bg-picker__confirm" role="alertdialog" aria-label={t("Hapus file ini?")}>
              <span>{t("Hapus file ini?")}</span>
              <button type="button" className="danger" disabled={busy} onClick={() => void remove(m)}>
                {t("Hapus")}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirmId(null)}>
                {t("Batal")}
              </button>
            </div>
          )}
        </div>
      ))}
      {usable.length === 0 && !onAdd && <span className="muted hint">{t("Impor foto/video di tab Media untuk memakai latar sendiri.")}</span>}
    </div>
  );
}
