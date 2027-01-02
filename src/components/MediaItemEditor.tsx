import { useState } from "react";
import { mediaItemBackground, parseMediaItem, type MediaItemOptions } from "../lib/mediaItem";
import { pickAndImportMedia } from "../lib/mediaImport";
import { mediaUrl } from "../lib/media";
import { toItemInput } from "../lib/service";
import type { Media, ServiceItem, ServiceItemInput } from "../lib/types";
import { t } from "../lib/i18n";
import { BackgroundPicker } from "./BackgroundPicker";
import { Modal } from "./Modal";
import { SlideRenderer } from "./SlideRenderer";

interface Props {
  /** null = butir baru. */
  item: ServiceItem | null;
  media: Media[];
  theme: string;
  onMediaAdded: (media: Media) => void;
  onSave: (input: ServiceItemInput) => void;
  onClose: () => void;
  onError: (e: unknown) => void;
}

/** Butir ibadah berupa foto atau video utuh. */
export function MediaItemEditor({ item, media, theme, onMediaAdded, onSave, onClose, onError }: Props) {
  const [mediaId, setMediaId] = useState<number | null>(item?.backgroundId ?? null);
  const [title, setTitle] = useState(item?.title ?? "");
  const [options, setOptions] = useState<MediaItemOptions>(() => parseMediaItem(item?.body ?? ""));
  const chosen = media.find((m) => m.id === mediaId && !m.missing);
  const body = JSON.stringify(options);
  const set = (patch: Partial<MediaItemOptions>) => setOptions((o) => ({ ...o, ...patch }));

  const pick = (id: number | null, added?: Media) => {
    const next = added ?? media.find((m) => m.id === id);
    // Judul mengikuti nama file selama belum diketik sendiri.
    if (next && (!title.trim() || title === chosen?.name)) setTitle(next.name);
    setMediaId(id);
  };
  const upload = async () => {
    try {
      const added = await pickAndImportMedia();
      if (!added) return;
      onMediaAdded(added);
      pick(added.id, added);
    } catch (e) {
      onError(e);
    }
  };
  const save = () => {
    if (!chosen) return;
    const base = item ? toItemInput(item) : { kind: "media" as const };
    onSave({ ...base, kind: "media", title: title.trim() || chosen.name, body, backgroundId: chosen.id });
  };

  return (
    <Modal
      title={item ? t("Ubah foto/video") : t("Tambah foto/video ke ibadah")}
      onClose={onClose}
      className="media-item-editor"
      footer={
        <>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button type="button" className="primary" disabled={!chosen} onClick={save}>
            {item ? t("Simpan") : t("Tambah ke ibadah")}
          </button>
        </>
      }
    >
      <div className="media-item-editor__preview">
        {chosen?.kind === "video" ? (
          <video key={chosen.id} src={mediaUrl(chosen.path)} poster={chosen.thumbPath ? mediaUrl(chosen.thumbPath) : undefined} controls muted style={{ objectFit: options.fit }} />
        ) : chosen ? (
          <SlideRenderer theme={theme} background={mediaItemBackground(chosen, body)} />
        ) : (
          <p className="muted">{t("Pilih foto atau video di bawah, atau tambah file baru.")}</p>
        )}
      </div>
      <BackgroundPicker media={media} value={mediaId} onChange={(id) => pick(id)} onAdd={() => void upload()} noDelete />
      <label className="field">
        {t("Judul di susunan ibadah")}
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="field">
        {t("Ukuran di layar")}
        <div className="segmented" role="radiogroup" aria-label={t("Ukuran di layar")}>
          <button type="button" role="radio" aria-checked={options.fit === "contain"} className={options.fit === "contain" ? "is-active" : undefined} onClick={() => set({ fit: "contain" })}>
            {t("Tampil utuh")}
          </button>
          <button type="button" role="radio" aria-checked={options.fit === "cover"} className={options.fit === "cover" ? "is-active" : undefined} onClick={() => set({ fit: "cover" })}>
            {t("Penuhi layar")}
          </button>
        </div>
      </div>
      {chosen?.kind === "video" && (
        <>
          <label className="checkbox">
            <input type="checkbox" checked={options.sound} onChange={(e) => set({ sound: e.target.checked })} />
            {t("Putar dengan suara")}
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={options.loop} onChange={(e) => set({ loop: e.target.checked })} />
            {t("Ulangi terus")}
          </label>
        </>
      )}
    </Modal>
  );
}
