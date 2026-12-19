import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { toLiveMedia } from "../lib/media";
import type { Media } from "../lib/types";
import { SlideRenderer } from "./SlideRenderer";

interface Props {
  media: Media;
  theme: string;
  /** Nama butir ibadah terpilih, bila ada (untuk "Jadikan latar butir"). */
  itemTitle: string | null;
  serviceTitle: string | null;
  isLogo: boolean;
  isLive: boolean;
  onShow: () => void;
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
          <figcaption>Sebagai latar (penggelapan {dim}%)</figcaption>
        </figure>
        <figure>
          <SlideRenderer theme={props.theme} background={{ ...live, dim: 0, fit: "contain" }} />
          <figcaption>Ditayangkan utuh</figcaption>
        </figure>
      </div>

      {media.missing && (
        <p className="warn">File media tidak ditemukan di folder data. Impor ulang file ini.</p>
      )}

      <div className="media-preview__form">
        <label className="field">
          Nama
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          Penggelapan latar: {dim}%
          <input type="range" min={0} max={90} step={5} value={dim} onChange={(e) => setDim(Number(e.target.value))} />
          <small>Makin gelap, makin mudah teks terbaca di atas foto yang ramai.</small>
        </label>
      </div>

      <div className="media-preview__actions">
        <button type="button" className="primary" onClick={props.onShow} disabled={media.missing}>
          Tayangkan di proyektor{media.kind === "video" ? " (dengan suara)" : ""}
        </button>
        {props.isLive && media.kind === "video" && (
          <span className="row">
            <button type="button" onClick={() => void api.mediaControl("play").catch(props.onError)}>
              ▶ Putar
            </button>
            <button type="button" onClick={() => void api.mediaControl("pause").catch(props.onError)}>
              ❚❚ Jeda
            </button>
            <button type="button" onClick={() => void api.mediaControl("restart").catch(props.onError)}>
              ⟲ Dari awal
            </button>
          </span>
        )}
      </div>
      <div className="media-preview__actions">
        {props.onSetServiceBackground && (
          <button type="button" onClick={props.onSetServiceBackground}>
            Jadikan latar ibadah{props.serviceTitle ? ` “${props.serviceTitle}”` : ""}
          </button>
        )}
        {props.onSetItemBackground && props.itemTitle && (
          <button type="button" onClick={props.onSetItemBackground}>
            Jadikan latar butir “{props.itemTitle}”
          </button>
        )}
        {media.kind === "image" && (
          <button type="button" onClick={props.onSetLogo} disabled={props.isLogo}>
            {props.isLogo ? "Sudah menjadi logo" : "Jadikan logo gereja (tombol L)"}
          </button>
        )}
      </div>
      <div className="row danger-zone">
        {confirmDelete ? (
          <>
            <span className="warn">Hapus media ini? Latar yang memakainya kembali ke latar tema.</span>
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
              Ya, hapus
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)}>
              Tidak
            </button>
          </>
        ) : (
          <button type="button" className="link" onClick={() => setConfirmDelete(true)}>
            Hapus media ini
          </button>
        )}
      </div>
    </div>
  );
}
