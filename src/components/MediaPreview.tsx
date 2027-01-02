import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { toLiveMedia } from "../lib/media";
import type { Media } from "../lib/types";
import { SlideRenderer } from "./SlideRenderer";
import { t } from "../lib/i18n";

interface Props {
  media: Media;
  theme: string;
  /** Nama butir ibadah terpilih, bila ada (untuk "Jadikan latar butir"). */
  itemTitle: string | null;
  serviceTitle: string | null;
  isLogo: boolean;
  isLive: boolean;
  onShow: () => void;
  /** Menjadikan media ini butir ibadah (null = tidak ada ibadah yang terbuka). */
  onAddToService: (() => void) | null;
  onSetServiceBackground: (() => void) | null;
  onSetItemBackground: (() => void) | null;
  onSetLogo: () => void;
  onChanged: () => void;
  onDeleted: () => void;
  onError: (e: unknown) => void;
}

const SAMPLE = "Contoh teks di atas latar\nUntuk memeriksa keterbacaan";

/** Panel tengah untuk media terpilih: pratinjau, penggelapan, dan tindakan. */
export function MediaPreview(props: Props) {
  const { media } = props;
  const [name, setName] = useState(media.name);
  const [dim, setDim] = useState(media.dim);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setName(media.name);
    setDim(media.dim);
    setConfirmDelete(false);
  }, [media]);

  // Simpan otomatis sesaat setelah berhenti mengubah.
  useEffect(() => {
    if (name === media.name && dim === media.dim) return;
    const timer = setTimeout(() => {
      if (!name.trim()) return;
      api
        .updateMedia(media.id, name.trim(), dim)
        .then(props.onChanged)
        .catch(props.onError);
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, dim]);

  const live = toLiveMedia({ ...media, dim });

  return (
    <div className="media-preview">
      <div className="media-preview__slides">
        <figure>
          <SlideRenderer theme={props.theme} background={live} text={SAMPLE} />
          <figcaption>{t("Sebagai latar (penggelapan {dim}%)", { dim })}</figcaption>
        </figure>
        <figure>
          <SlideRenderer theme={props.theme} background={{ ...live, dim: 0, fit: "contain" }} />
          <figcaption>{t("Ditayangkan utuh")}</figcaption>
        </figure>
      </div>

      {media.missing && (
        <p className="warn">{t("File media tidak ditemukan di folder data. Impor ulang file ini.")}</p>
      )}

      <div className="media-preview__form">
        <label className="field">
          {t("Nama")}
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          {t("Penggelapan latar: {dim}%", { dim })}
          <input type="range" min={0} max={90} step={5} value={dim} onChange={(e) => setDim(Number(e.target.value))} />
          <small>{t("Makin gelap, makin mudah teks terbaca di atas foto yang ramai.")}</small>
        </label>
      </div>

      <div className="media-preview__actions">
        <button type="button" className="primary" onClick={props.onShow} disabled={media.missing}>
          {media.kind === "video" ? t("Tayangkan di proyektor (dengan suara)") : t("Tayangkan di proyektor")}
        </button>
        {props.onAddToService && (
          <button type="button" onClick={props.onAddToService} disabled={media.missing} title={t("Tambahkan ke {name}", { name: props.serviceTitle ?? "" })}>
            {t("+ ke Ibadah")}
          </button>
        )}
        {props.isLive && media.kind === "video" && (
          <span className="row">
            <button type="button" onClick={() => void api.mediaControl("play").catch(props.onError)}>
              {t("▶ Putar")}
            </button>
            <button type="button" onClick={() => void api.mediaControl("pause").catch(props.onError)}>
              {t("❚❚ Jeda")}
            </button>
            <button type="button" onClick={() => void api.mediaControl("restart").catch(props.onError)}>
              {t("⟲ Dari awal")}
            </button>
          </span>
        )}
      </div>
      <div className="media-preview__actions">
        {props.onSetServiceBackground && (
          <button type="button" onClick={props.onSetServiceBackground}>
            {props.serviceTitle ? t("Jadikan latar ibadah “{name}”", { name: props.serviceTitle }) : t("Jadikan latar ibadah")}
          </button>
        )}
        {props.onSetItemBackground && props.itemTitle && (
          <button type="button" onClick={props.onSetItemBackground}>
            {t("Jadikan latar butir “{name}”", { name: props.itemTitle })}
          </button>
        )}
        {media.kind === "image" && (
          <button type="button" onClick={props.onSetLogo} disabled={props.isLogo}>
            {props.isLogo ? t("Sudah menjadi logo") : t("Jadikan logo gereja (tombol L)")}
          </button>
        )}
      </div>
      <div className="row danger-zone">
        {confirmDelete ? (
          <>
            <span className="warn">{t("Hapus media ini? Latar yang memakainya kembali ke latar tema.")}</span>
            <button
              type="button"
              className="danger"
              onClick={() =>
                void api
                  .deleteMedia(media.id)
                  .then(props.onDeleted)
                  .catch(props.onError)
              }
            >
              {t("Ya, hapus")}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)}>
              {t("Tidak")}
            </button>
          </>
        ) : (
          <button type="button" className="link" onClick={() => setConfirmDelete(true)}>
            {t("Hapus media ini")}
          </button>
        )}
      </div>
    </div>
  );
}
